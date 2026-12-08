#!/usr/bin/env python3
"""Re-pin every idea of a video to the board on SCREEN when he said it (Phase 1, gold boards).

Input: the picker's timeline (screen-track.py pick: one frame every 5 s, each frame's board
PICKED among the real game's positions and legal analysis lines from them — never read
freely), the video's bank-full (the moment times, the board the tagger saw) and the ideas.

  repin-boards.py <video> <timeline.json> <bank-full.json> <ideas-dir|gold.json> <out-dir> <bank-boards.json>

Ideas come in two shapes: the Haiku table (<dir>/cNNN.json, `moments[].i` = the tagger's
unit index, rebuilt exactly as haiku/prep.py cut it) and the hand gold
(data/danya-gold-transcript/<id>.json, each idea with its own `t`).

Each idea gets
  boardCheck  ok | fixed | other-game | unreadable
  boardT      the frame time the board was read at
  fenBank     the board the tagger saw (bank-full)
  fen         the board on screen (ok/fixed), else the bank's
  boardKind   game | line;  boardGame/boardPly (game) or boardBase/boardLine (line)
  boardTop / boardMargin   squares read alike / lead over the next board (>= 2: no single
              misread square could have picked another board)
The report (<out-dir>/<video>.report.json) measures play (live) and review boards apart.
"""
import json, os, sys, collections, glob
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import chess
import common, tag

SPAN_PAD = 2.5
LAYOUT_LIVE = float(os.environ.get('LAYOUT_LIVE', '0.1'))  # a frame this close to his live-play
# layout (screen-track pick 'layout') with an unmatched board is his own game, not a sample  # a frame half a step outside the span still shows what he was looking at


def placement(f):
    return f.split()[0] if f else None


def units_of(bank, t_end=None):
    """The tagger's units, exactly as haiku/prep.py cut them, with a time span each."""
    moves = [m for m in bank.get('moves') or [] if m.get('fen')]
    units = []
    for mi, m in enumerate(moves):
        w = (m.get('said') or '').split()
        parts = [w[k:k + tag.SEG_WORDS] for k in range(0, len(w), tag.SEG_WORDS)] or [[]]
        t0 = m.get('t')
        t1 = moves[mi + 1].get('t') if mi + 1 < len(moves) else None
        if t0 is not None and t1 is None and t_end and t_end > t0:
            t1 = t_end  # the last moment's talk runs to the video's end (his review)
        if t0 is not None and (t1 is None or t1 < t0):
            t1 = t0 + 10 * len(parts)
        if mi == 0 and t0 is not None and t0 > 0:
            # the first moment carries every word said before it (the talk over the games the
            # bank did not track): its units run from the video's start, not from its move
            s0 = 0.0
        else:
            s0 = t0
        for n in range(len(parts)):
            if t0 is None:
                a = b = None
            else:
                a = s0 + (t1 - s0) * n / len(parts)
                b = s0 + (t1 - s0) * (n + 1) / len(parts)
            units.append({'mi': mi, 'fen': m['fen'], 't': t0, 'a': a, 'b': b})
    return units


def mark_runs(rows):
    """runMargin: the best margin over the run of consecutive frames that picked the same
    board. The board stays on screen while he talks; one frame read clear of every other
    board (margin >= 2) settles the run, a close frame inside it does not unsettle it."""
    k = 0
    while k < len(rows):
        if rows[k]['kind'] not in ('game', 'line'):
            k += 1; continue
        j = k
        while j + 1 < len(rows) and rows[j + 1]['kind'] in ('game', 'line') and \
                placement(rows[j + 1]['fen']) == placement(rows[k]['fen']):
            j += 1
        m = max(r['margin'] for r in rows[k:j + 1])
        for r in rows[k:j + 1]:
            r['runMargin'] = m; r['runLen'] = j - k + 1
        k = j + 1


def board_for(rows, a, b, te, moves=None):
    """The screen's board for a stretch of talk [a, b]: among the frames inside it, the
    nearest to the talk's middle (te) whose board is SURE (its run has margin >= 2), else
    one with margin 1 (one extra exact misread needed for another board).  A stretch whose
    only reads are ties (margin 0: a piece mid-move, an arrow on a square) is held out:
    returns a row of kind 'tie'.  Returns (row, number of boards seen in the span)."""
    span = [r for r in rows if a - SPAN_PAD <= r['t'] <= b + SPAN_PAD]
    if not span:
        span = sorted(rows, key=lambda r: abs(r['t'] - te))[:1]
    picked = [r for r in span if r['kind'] in ('game', 'line')]
    if picked:
        boards = {placement(r['fen']) for r in picked}
        for ok in (lambda r: r.get('runMargin', r['margin']) >= 2,
                   lambda r: r.get('runMargin', r['margin']) >= 1):
            good = [r for r in picked if ok(r)]
            if good:
                # several boards in the stretch: the one his named move is played on wins
                if moves and len({placement(r['fen']) for r in good}) > 1:
                    fit = [r for r in good if legal_first(r['fen'], moves)]
                    good = fit or good
                return min(good, key=lambda r: abs(r['t'] - te)), len(boards)
        r = min(picked, key=lambda r: abs(r['t'] - te))
        return dict(r, kind='tie'), len(boards)
    kinds = collections.Counter(r['kind'] for r in span)
    r = min(span, key=lambda r: abs(r['t'] - te))
    if kinds.get('other-game'):
        r = min([x for x in span if x['kind'] == 'other-game'], key=lambda x: abs(x['t'] - te))
    return r, 0


def legal_first(fen, moves):
    """Is the idea's first named move legal on this board (either side to move)?"""
    if not fen or not moves:
        return None
    m = moves[0]
    for turn in (True, False):
        b = chess.Board(fen); b.turn = turn; b.ep_square = None
        try:
            b.parse_san(m.replace('...', '').lstrip('.0123456789 '))
            return True
        except Exception:
            pass
    return False


def norm_san(m):
    return (m or '').replace('...', '').lstrip('.0123456789 ').rstrip('+#!?')


def named_moves(idea):
    ms = list(idea.get('moves') or [])
    for k in ('san', 'fenFixedMove'):
        if idea.get(k):
            ms.insert(0, idea[k])
    return [norm_san(m) for m in ms if norm_san(m)]


def one_move(f1, f2, ms):
    """Is f2 one of the idea's named moves played on f1 (either side to move)?"""
    for m in ms:
        for turn in (True, False):
            bd = chess.Board(f1); bd.turn = turn; bd.ep_square = None
            try:
                bd.push_san(m)
            except Exception:
                continue
            if bd.board_fen() == placement(f2):
                return m
    return None


def keep_adjacent(r, idea, fen_bank):
    """The tagger pinned a named move's idea to the board just before or just after that
    move; the screen shows the other one. Same position, the move apart: keep the bank's
    board (its convention), proven by the move itself."""
    ms = named_moves(idea)
    if not ms or not fen_bank or r['kind'] not in ('game', 'line') or placement(r['fen']) == placement(fen_bank):
        return r
    m = one_move(fen_bank, r['fen'], ms) or one_move(r['fen'], fen_bank, ms)
    if m:
        return dict(r, fen=fen_bank, adjacentVia=m)
    return r


def stamp(idea, r, nboards, fen_bank, t_frame):
    idea['fenBank'] = fen_bank
    idea['boardT'] = t_frame
    for k in ('boardKind', 'boardGame', 'boardPly', 'boardBase', 'boardLine', 'boardTop',
              'boardMargin', 'boardRunMargin', 'boardsInSpan', 'boardNear', 'boardWhy', 'boardBeforeMove', 'boardAdjacentVia'):
        idea.pop(k, None)
    if r and r['kind'] in ('game', 'line'):
        idea['fen'] = r['fen']
        idea['boardCheck'] = 'ok' if placement(r['fen']) == placement(fen_bank) else 'fixed'
        idea['boardKind'] = r['kind']
        if r['kind'] == 'game':
            idea['boardGame'], idea['boardPly'] = r.get('gameId'), r.get('ply')
        else:
            idea['boardBase'], idea['boardLine'] = r.get('base'), r.get('line')
        idea['boardTop'], idea['boardMargin'] = r['top'], r['margin']
        idea['boardRunMargin'] = r.get('runMargin', r['margin'])
        idea['boardsInSpan'] = nboards
        if r.get('adjacentVia'):
            idea['boardAdjacentVia'] = r['adjacentVia']
    else:
        idea['fen'] = fen_bank
        sample = r and r['kind'] == 'other-game' and r.get('layout', 1) > LAYOUT_LIVE
        idea['boardCheck'] = 'other-game' if sample else 'unreadable'
        if r and r['kind'] == 'other-game' and not sample:
            r = dict(r, kind='live game not in the archive')
        if r:
            idea['boardWhy'] = r['kind']
            if r.get('top') is not None:
                idea['boardTop'] = r['top']


def prev_map(boards_path):
    prev = {}
    if boards_path and os.path.exists(boards_path):
        for g in json.load(open(boards_path)).get('games') or []:
            mv = [m for m in g.get('moves') or [] if m.get('fen')]
            for a, b in zip(mv, mv[1:]):
                prev.setdefault(placement(b['fen']), (a['fen'], b.get('san')))
    return prev


EYE = os.path.join(here, 'board-eye.json')  # {video: {frame t: ok|wrong|unsure}}, by eye


def main(v, tl_path, bank_path, ideas_src, out_dir, boards_path=None):
    prev = prev_map(boards_path)
    eye = (json.load(open(EYE)).get(v) or {}) if os.path.exists(EYE) else {}
    tl = json.load(open(tl_path))['timeline']
    mark_runs(tl)
    bank = json.load(open(bank_path))
    spans = common.game_spans(bank)
    os.makedirs(out_dir, exist_ok=True)
    rows, docs = [], []  # (idea, register); (path, doc) written once the eye verdicts are in
    if os.path.isdir(ideas_src):
        units = units_of(bank, max(r['t'] for r in tl) + 2.5)
        odir = os.path.join(out_dir, v); os.makedirs(odir, exist_ok=True)
        for p in sorted(glob.glob(os.path.join(ideas_src, 'c*.json'))):
            if '.check' in p:
                continue
            d = json.load(open(p))
            for mo in d.get('moments') or []:
                u = units[mo['i']] if mo['i'] < len(units) else None
                for idea in mo.get('ideas') or []:
                    if u is None or u['a'] is None:
                        stamp(idea, None, 0, u and u['fen'], None); idea['boardWhy'] = 'no time'
                        rows.append((idea, 'unknown')); continue
                    te = (u['a'] + u['b']) / 2
                    r, nb = board_for(tl, u['a'], u['b'], te, named_moves(idea))
                    if r:
                        r = keep_adjacent(r, idea, u['fen'])
                    stamp(idea, r, nb, u['fen'], r['t'] if r else None)
                    idea['t'] = round(te, 1)
                    rows.append((idea, common.register_of(te, spans)))
            docs.append((os.path.join(odir, os.path.basename(p)), d))
    else:
        d = json.load(open(ideas_src))
        for idea in d['ideas']:
            t = idea.get('t')
            if t is None:
                stamp(idea, None, 0, idea.get('fen'), None); rows.append((idea, idea.get('register', 'unknown'))); continue
            r, nb = board_for(tl, t, t + 8, t + 2, named_moves(idea))
            if r:
                r = keep_adjacent(r, idea, idea.get('fenBank') or idea.get('fen'))
            fen_bank = idea.get('fenBank') or idea.get('fen')
            stamp(idea, r, nb, fen_bank, r['t'] if r else None)
            rows.append((idea, idea.get('register') or common.register_of(t, spans)))
        docs.append((os.path.join(out_dir, v + '.json'), d))
    for idea, _ in rows:  # the by-eye verdicts: a frame seen wrong or unsure is held out
        vv = eye.get('%.1f' % idea['boardT']) if idea.get('boardT') is not None else None
        if isinstance(vv, dict):  # a verdict holds only for the pick it was made on
            fr = next((r for r in tl if r['t'] == idea['boardT']), {})
            vv = vv['verdict'] if placement(fr.get('fen')) == vv.get('pick') else None
        if vv:
            idea['boardEye'] = vv
            if vv != 'ok' and idea['boardCheck'] in ('ok', 'fixed'):
                idea['boardCheck'], idea['boardWhy'], idea['fen'] = 'unreadable', 'by eye: ' + vv, idea['fenBank']
    for path, d in docs:
        json.dump(d, open(path, 'w'), indent=1)
    rep = {'video': v, 'ideas': len(rows), 'frames': dict(collections.Counter(r['kind'] for r in tl))}
    for reg in ('live', 'review'):
        xs = [i for i, g in rows if g == reg]
        c = collections.Counter(i['boardCheck'] for i in xs)
        on = [i for i in xs if i['boardCheck'] in ('ok', 'fixed')]
        sure = [i for i in on if i.get('boardTop', 0) >= 63 and i.get('boardRunMargin', 0) >= 2]
        eyed = [i for i in on if i not in sure and i.get('boardEye') == 'ok']
        close1 = [i for i in on if i not in sure and i.get('boardRunMargin', 0) == 1]
        close0 = [i for i in on if i not in sure and i.get('boardRunMargin', 0) == 0]
        mv = [i for i in on if i.get('moves')]
        rep[reg] = {'ideas': len(xs), 'checks': dict(c),
                    'onBoard': len(on), 'sure': len(sure), 'close1': len(close1), 'close0': len(close0), 'closeSeenOk': len(eyed),
                    'acc': round((len(sure) + len(eyed)) / len(on), 4) if on else None,
                    'sureShare': round(len(sure) / len(on), 4) if on else None,
                    'kinds': dict(collections.Counter(i.get('boardKind') for i in on)),
                    'movesLegalScreen': sum(1 for i in mv if legal_first(i['fen'], i['moves'])),
                    'movesLegalBank': sum(1 for i in mv if legal_first(i['fenBank'], i['moves'])),
                    'withMoves': len(mv)}
    json.dump(rep, open(os.path.join(out_dir, v + '.report.json'), 'w'), indent=1)
    print(json.dumps(rep))


if __name__ == '__main__':
    main(*sys.argv[1:7])
