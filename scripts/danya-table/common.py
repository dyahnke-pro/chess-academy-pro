"""Shared helpers for the offline Danya narration tagger (scripts/danya-table).

Offline only: the model is called once per video to build the table; the app
never calls it. The key comes from env DEEPSEEK_KEY (never printed, never saved).
"""
import json
import os
import re
import time
import urllib.request
import urllib.error

import chess

API = 'https://api.deepseek.com/chat/completions'
MODEL = os.environ.get('DANYA_TABLE_MODEL', 'deepseek-chat')

KINDS = [
    'opening-name', 'move-purpose', 'threat-made', 'threat-answered', 'tactic-found',
    'tactic-missed', 'why-not-move', 'plan', 'plan-change', 'weakness', 'piece-square',
    'trade', 'pawn-break', 'king-safety', 'decision-weight', 'evaluation',
    'endgame-technique', 'principle', 'habit', 'practical', 'history', 'other-game', 'other',
]
ABOUT = ['board', 'try', 'general']

USAGE = {'prompt': 0, 'completion': 0, 'cached': 0, 'calls': 0}


def api_key():
    k = os.environ.get('DEEPSEEK_KEY', '').strip()
    if not k:
        raise SystemExit('DEEPSEEK_KEY not set')
    return k


def chat(system, user, max_tokens=4000, retries=5, model=None):
    body = json.dumps({
        'model': model or MODEL,
        'temperature': float(os.environ.get('DANYA_TEMPERATURE', 0)),
        'max_tokens': max_tokens,
        'response_format': {'type': 'json_object'},
        'messages': [{'role': 'system', 'content': system}, {'role': 'user', 'content': user}],
    }).encode()
    last = None
    for attempt in range(retries):
        if attempt and isinstance(last, json.JSONDecodeError):
            # temperature 0 returns the same broken JSON every time: a retry
            # after a malformed reply asks again with a little variation
            b = json.loads(body); b['temperature'] = min(0.2 * attempt, 0.8); body = json.dumps(b).encode()
        req = urllib.request.Request(API, data=body, headers={
            'Content-Type': 'application/json', 'Authorization': 'Bearer ' + api_key()})
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                d = json.loads(r.read())
            u = d.get('usage', {})
            USAGE['prompt'] += u.get('prompt_tokens', 0)
            USAGE['completion'] += u.get('completion_tokens', 0)
            USAGE['cached'] += u.get('prompt_cache_hit_tokens', 0)
            USAGE['calls'] += 1
            txt = d['choices'][0]['message']['content']
            return json.loads(txt)
        except (urllib.error.URLError, json.JSONDecodeError, KeyError, TimeoutError, OSError) as e:
            last = e
            if isinstance(e, urllib.error.HTTPError) and e.code in (401, 402):
                raise SystemExit(f'deepseek {e.code}')
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f'deepseek failed: {last}')


def board_text(fen):
    """Piece list per side, so the model never has to decode FEN squares."""
    b = chess.Board(fen)
    out = []
    for color, name in ((chess.WHITE, 'White'), (chess.BLACK, 'Black')):
        ps = []
        for pt in (chess.KING, chess.QUEEN, chess.ROOK, chess.BISHOP, chess.KNIGHT, chess.PAWN):
            for sq in sorted(b.pieces(pt, color)):
                ps.append((chess.piece_symbol(pt).upper() if pt != chess.PAWN else '') + chess.square_name(sq))
        out.append(f'{name}: ' + ' '.join(ps))
    out.append(('White' if b.turn else 'Black') + ' to move')
    return '; '.join(out)


SQ = re.compile(r'^[a-h][1-8]$')
PIECE = {'K': chess.KING, 'Q': chess.QUEEN, 'R': chess.ROOK, 'B': chess.BISHOP, 'N': chess.KNIGHT, 'P': chess.PAWN}


def _play(board, sans):
    """Play a SAN sequence; return list of booleans (legal at its turn)."""
    ok = []
    b = board.copy()
    for s in sans:
        try:
            m = b.parse_san(s)
            b.push(m)
            ok.append(True)
        except Exception:
            ok.append(False)
            break
    return ok, b


def validate(idea, fen, prev_fen, line):
    """Check every square/piece/move claim against the real boards. Drops what is false.
    Returns (idea, dropped_count)."""
    dropped = 0
    boards = [chess.Board(fen)]
    if prev_fen:
        boards.append(chess.Board(prev_fen))
    # moves: a named move is true if it is the move just played, legal now, legal on the
    # board before it, or legal in sequence after the other moves the idea names.
    moves = [m for m in (idea.get('moves') or []) if isinstance(m, str)]
    good_moves = []
    seq_board = boards[0].copy()
    for m in moves:
        mm = m.strip().lstrip('.').replace('…', '').replace('0-0-0', 'O-O-O').replace('0-0', 'O-O')
        ok = False
        if mm in (line or []):
            ok = True
        for b in [seq_board] + boards:
            try:
                b.parse_san(mm)
                ok = True
                break
            except Exception:
                pass
        if ok:
            good_moves.append(mm)
        elif mm:
            # a move on ANOTHER board (his review lines, side examples) is not false:
            # keep it, marked, so the idea is not stripped of its moves (2026-12-07)
            idea.setdefault('movesOffBoard', []).append(mm)
            try:
                seq_board.push(seq_board.parse_san(mm))
            except Exception:
                pass
        else:
            dropped += 1
    idea['moves'] = good_moves
    # boards a piece may stand on: now, before the move, after the idea's line
    after = [seq_board] if good_moves else []
    good_pieces = []
    for p in (idea.get('pieces') or []):
        if not isinstance(p, dict):
            dropped += 1
            continue
        sq, pc, col = str(p.get('square', '')).lower(), str(p.get('piece', '')).upper()[:1], str(p.get('color', '')).lower()[:1]
        if not SQ.match(sq) or pc not in PIECE or col not in ('w', 'b'):
            dropped += 1
            continue
        want = chess.Piece(PIECE[pc], chess.WHITE if col == 'w' else chess.BLACK)
        scope = boards + after  # now, before the move just played, or after the idea's own line
        if any(b.piece_at(chess.parse_square(sq)) == want for b in scope):
            good_pieces.append({'piece': pc, 'color': col, 'square': sq})
        else:
            idea.setdefault('piecesOffBoard', []).append({'piece': pc, 'color': col, 'square': sq})
            dropped += 1
    idea['pieces'] = good_pieces
    sqs = []
    for s in (idea.get('squares') or []):
        s = str(s).lower()
        if SQ.match(s):
            sqs.append(s)
        else:
            dropped += 1
    idea['squares'] = sorted(set(sqs))
    return idea, dropped


def shares_run(text, said, n=6):
    """True if text repeats a run of n+ of his words (the quote guard)."""
    w = re.findall(r"[a-z0-9']+", text.lower())
    s = ' ' + ' '.join(re.findall(r"[a-z0-9']+", said.lower())) + ' '
    for i in range(len(w) - n + 1):
        if ' ' + ' '.join(w[i:i + n]) + ' ' in s:
            return True
    return False


def game_end_t(moves):
    """The game ends at the first moment that reaches the main game's highest ply; later
    moments are his post-game review (rewinds during the game stay live side-analysis)."""
    plies = [m.get('ply') or 0 for m in moves]
    if not plies:
        return None
    top = max(plies)
    return next(m['t'] for m in moves if (m.get('ply') or 0) == top)


def game_spans(bank):
    """[[start, end], ...] of the games he plays live in this video: from the recovered
    games when the bank has them (fullbank.py), else one span ending at game_end_t."""
    moves = [m for m in bank.get('moves') or [] if m.get('fen')]
    spans = [list(s) for s in bank.get('spans') or []]
    te = game_end_t([m for m in moves if m.get('boardSource') != 'recovered'])
    if not spans:
        return [[0, te]] if te is not None else []
    for s in spans:  # the tracker may have seen the live game run past the recovered timing
        if te is not None and s[0] <= te and 0 < te - s[1] < 300:
            s[1] = te
    return sorted(spans)


def register_of(t, end_t):
    """end_t: a time (the old single-game end) or game_spans().  Talk before the first
    game is live (the intro); after a game ends it is review until the next game starts.
    Measured on the gold: 1,477 of 1,516 ideas agree (97.4%, 2026-12-07); the misses sit
    near a game's end, where recovered timing is a minute off."""
    if end_t is None or t is None:
        return 'live'
    if not isinstance(end_t, list):
        return 'live' if t <= end_t else 'review'
    for k, s in enumerate(end_t):
        s0, s1 = s[0], s[1]
        if t <= s1:
            return 'live' if (k == 0 or t >= s0 - 30) else 'review'
    return 'review' if end_t else 'live'


def side_at(t, spans, default):
    """The streamer's colour at time t: the game being played or just reviewed (the last
    span that started by then). A video can hold games with both colours (the Scandinavian
    video: White in game 1, Black in game 2); one side per video flipped every 'we'."""
    side = None
    for s in spans or []:
        if len(s) > 2 and s[2] in ('white', 'black') and (t is None or s[0] - 60 <= t):
            side = s[2] if (t is None or t <= s[1] + SIDE_AFTER_END_S) else None
    return side or default


# Past this long after a game's end the colour is not known from the bank: a game the
# tracker never saw can be running (-Y5bZoD6TM0: 30 minutes of a second game, as White,
# sat after a Black game's span and every "we" was told Black).  The caller's default
# then applies ('unknown' for the Haiku path: decide from what he says).
SIDE_AFTER_END_S = 600


def line_by_side(fen, line):
    """The moves just played, each labelled with the side that played it."""
    line = list(line or [])
    if not line:
        return '-'
    turn = chess.Board(fen).turn  # side to move now; the last move was the other side's
    out = []
    for k, san in enumerate(reversed(line)):
        mover = (not turn) if k % 2 == 0 else turn
        out.append(('White ' if mover else 'Black ') + san)
    return ', '.join(reversed(out))


def legal_sans(fen):
    b = chess.Board(fen)
    return ' '.join(sorted(b.san(m) for m in b.legal_moves))
