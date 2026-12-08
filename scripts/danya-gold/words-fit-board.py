#!/usr/bin/env python3
"""THE WORDS MUST FIT THE BOARD (David 2026-12-08, after 475#184: "…Rde8" pinned to a board
with no rook on d8 passed the gold check as "ok", because the check asked only whether we read
the SCREEN right, never whether his WORDS can be about that board).

For every gold idea that names a move (SAN in his words), the first named move must be one of:
  - legal on the pinned board (either side: he often names the reply first), or
  - the move that reached the pinned board (its `san` / the game's ply), or
  - a move the line on the pinned board already played (`path`).
Otherwise the idea is a MISFIT. For a misfit, look along the REAL game (bank-boards moves, every
ply, not the 5-second screen samples) from the pinned ply up to 8 plies ahead and 2 back, and
from the screen timeline 20 s either way, for a board where it fits; prefer the nearest in time
forward (he talks ahead of his clicks in review). Re-pin there with boardCheck 'refit' (fenWas
kept), or hold the idea out as boardCheck 'misfit' with the reason. Never silently kept.

  python3 -I scripts/danya-gold/words-fit-board.py data/danya-gold-r1 [--write]
"""
import json, glob, os, re, sys
import chess

# Only unambiguous MOVES: a piece letter + square, a capture, or castling. A bare square
# ("the d4 pawn", "grab e4", "king on e8") is a place, not a move, and is never checked.
SAN = re.compile(r'(?<![A-Za-z0-9])(?:\.\.\.|…)?((?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|O-O-O|O-O)(?:=[QRBN])?[+#]?)(?![a-z0-9])')
TL = '/home/claude/wt-data2/data/danya-build-backup/board-check/timelines'


def named(text):
    return [m.group(1) for m in SAN.finditer(text or '')]


def legal_either(fen, san):
    try:
        b = chess.Board(fen)
    except Exception:
        return False
    s = san.rstrip('+#')
    for side in (b.turn, not b.turn):
        bb = b.copy(stack=False); bb.turn = side; bb.ep_square = None
        if side != b.turn:
            bb.castling_rights = b.castling_rights
        try:
            bb.parse_san(s); return True
        except Exception:
            pass
    return False


def same(a, b):
    return a.rstrip('+#') == b.rstrip('+#')


def fits(fen, reached_by, path, san):
    if reached_by and same(reached_by, san):
        return True
    if any(same(p, san) for p in (path or [])):
        return True
    return legal_either(fen, san)


def main(d, write):
    tot = {'withMoves': 0, 'fit': 0, 'refit': 0, 'misfit': 0}
    rows = []
    for f in sorted(glob.glob(os.path.join(d, '*.json'))):
        v = os.path.basename(f)[:-5]
        doc = json.load(open(f)); ideas = doc['ideas']
        games = json.load(open(f'/tmp/bank-boards/{v}.json'))['games'] if os.path.exists(f'/tmp/bank-boards/{v}.json') else []
        moves = {(g['gameId'], m['ply']): m for g in games for m in g['moves']}
        tl = json.load(open(f'{TL}/{v}.json'))['timeline'] if os.path.exists(f'{TL}/{v}.json') else []
        for n, i in enumerate(ideas):
            ns = [s for s in named(i.get('idea')) if s not in ('a1',)]
            if not ns or not i.get('fen') or i.get('boardCheck') in ('other-game',):
                continue
            tot['withMoves'] += 1
            first = ns[0]
            path = i.get('path') if isinstance(i.get('path'), list) else None
            if fits(i['fen'], i.get('san'), path, first):
                tot['fit'] += 1; continue
            # candidates: real game plies near the pinned ply, then screen frames near t
            cands = []
            gid, ply = i.get('boardGame'), i.get('boardPly')
            if gid and ply is not None:
                for dp in list(range(1, 9)) + [-1, -2]:
                    m = moves.get((gid, ply + dp))
                    if m:
                        cands.append((abs(dp), 'game', m['fen'], m.get('san'), ply + dp))
            t = i.get('t') or 0
            for e in tl:
                if e.get('fen') and abs(e['t'] - t) <= 20 and e.get('kind') in ('game', 'line'):
                    cands.append((abs(e['t'] - t) / 5 + (0 if e['t'] >= t else 0.5), e['kind'], e['fen'], None, e.get('ply')))
            hit = None
            for c in sorted(cands, key=lambda c: c[0]):
                if fits(c[2], c[3], None, first):
                    hit = c; break
            row = {'video': v, 'id': f'{v}#{n}', 'idea': i['idea'], 'named': first, 'fenWas': i['fen']}
            if hit:
                tot['refit'] += 1
                row.update(status='refit', fen=hit[2], via=hit[1], ply=hit[4])
                if write:
                    i.setdefault('fenWas', i['fen']); i['fen'] = hit[2]; i['boardCheck'] = 'refit'
                    i['boardKind'] = hit[1]; i['boardPly'] = hit[4]
                    if hit[3]:
                        i['san'] = hit[3]
            else:
                tot['misfit'] += 1
                row.update(status='misfit', why=f'{first} fits no board within 8 plies / 20 s')
                if write:
                    i['boardCheck'] = 'misfit'; i['misfitWhy'] = row['why']
            rows.append(row)
        if write:
            json.dump(doc, open(f, 'w'), ensure_ascii=False, indent=1)
    json.dump({'totals': tot, 'rows': rows}, open(os.path.join(d, '..', 'danya-gold-r1-wordsfit.json'), 'w'), indent=1)
    print(json.dumps(tot))


if __name__ == '__main__':
    main(sys.argv[1], '--write' in sys.argv)
