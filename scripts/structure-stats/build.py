#!/usr/bin/env python3
"""THE POPULATION TABLE (`src/data/structure-stats.json`) read by `structureStats`:
counts over the model-game sample of master games (public/data/model-games, the
games themselves, 54,816), never a typed number.

  structures[name]: games where the named structure (namedStructure.ts rules,
    read by extract.ts) stands at some ply <= 80; whitePoints over
    the scored games (a win 1, a draw 1/2); firstMove counts; pieces =
    games with that piece on that square two plies after it forms, still standing (non-pawn,
    non-king) and pawns likewise (key 'bP@a6'); visits = games where a knight of
    that side stood on that square at some ply while the structure stood.
  shapes['hedgehog:elsewhere:c2']: games where the shape stands.
  nd5: by White's c-pawn square, [games with the d5 sacrifice set-up, games
    where Nc3-d5 was played from it] (extract.ts).
  balances['q0r2m-3']: games where a material balance (queens, rooks, minor
    pieces: one side's count minus the other's, read the larger way round)
    stood unchanged for four plies (extract.ts), other than level.
  openSicilian[boardKey]: for boards after 1.e4 c5 (plies 2..10, >= 100 games
    in the sample): [games through the board, games where White's d-pawn and
    Black's c-pawn are both gone with White's e4 standing, by ply 40].

  python3 -I scripts/structure-stats/build.py /tmp/botC-games.jsonl src/data/structure-stats.json
"""
import json, sys, glob, collections, chess
src, out = sys.argv[1], sys.argv[2]
FIRST = {'e4', 'd4', 'c4', 'Nf3'}
structs = {}
shapes = {}
nd5 = {}
bal = collections.Counter()
n = 0
for l in open(src):
    g = json.loads(l); n += 1
    fm = g['first'] if g['first'] in FIRST else 'other'
    for name, s in g['structs'].items():
        e = structs.setdefault(name, {'games': 0, 'firstMove': collections.Counter(), 'pieces': collections.Counter(), 'pawns': collections.Counter()})
        e['games'] += 1; e['firstMove'][fm] += 1
        pts = {'1-0': 1.0, '0-1': 0.0, '1/2-1/2': 0.5}.get(g['result'])
        if pts is not None: e['white'] = e.get('white', 0) + pts; e['scored'] = e.get('scored', 0) + 1
        for p in s['pieces']:
            (e['pawns'] if p[1] == 'P' else e['pieces'])[p] += 1
    for name, ks in g.get('visits', {}).items():
        e = structs.setdefault(name, {'games': 0, 'firstMove': collections.Counter(), 'pieces': collections.Counter(), 'pawns': collections.Counter()})
        e.setdefault('visits', collections.Counter()).update(ks)
    for key in g['shapes']:
        e = shapes.setdefault(key, {'games': 0, 'firstMove': collections.Counter()})
        e['games'] += 1; e['firstMove'][fm] += 1
    seenb = set()
    for k in g['imb']:
        w, b = k.split('|')
        cnt = lambda x, t: int(x[x.index(t) + 1])
        dq = cnt(w, 'Q') - cnt(b, 'Q'); dr = cnt(w, 'R') - cnt(b, 'R'); dm = cnt(w, 'B') + cnt(w, 'N') - cnt(b, 'B') - cnt(b, 'N')
        if (dq, dr, dm) == (0, 0, 0): continue
        cls = max((dq, dr, dm), (-dq, -dr, -dm))
        seenb.add(f'q{cls[0]}r{cls[1]}m{cls[2]}')
    for c in seenb: bal[c] += 1
    for c, (seen, played) in g['nd5'].items():
        e = nd5.setdefault(c, [0, 0]); e[0] += seen; e[1] += played
# the open Sicilian trade by board, read from the games themselves
op = collections.defaultdict(lambda: [0, 0])
for f in sorted(glob.glob('public/data/model-games/games/*.json')):
    for gm in json.load(open(f)).values():
        sans = gm['sans'].split()
        if sans[:2] != ['e4', 'c5']: continue
        b = chess.Board(); keys = []; opened = False
        for i, s in enumerate(sans[:40]):
            try: b.push_san(s)
            except Exception: break
            if 2 <= i + 1 <= 10: keys.append(' '.join(b.fen().split()[:4]))
            wd = any(chess.square_file(q) == 3 for q in b.pieces(chess.PAWN, chess.WHITE))
            bc = any(chess.square_file(q) == 2 for q in b.pieces(chess.PAWN, chess.BLACK))
            e4 = b.piece_at(chess.E4)
            if not wd and not bc and e4 and e4.symbol() == 'P': opened = True; break
        for k in set(keys):
            op[k][0] += 1; op[k][1] += int(opened)
res = {
    'source': 'public/data/model-games (master games, decisive games only, replayed by scripts/structure-stats/extract.ts)',
    'games': n,
    'structures': {k: {'games': v['games'], 'whitePoints': v.get('white', 0), 'scored': v.get('scored', 0), 'firstMove': dict(v['firstMove']), 'pieces': {p: c for p, c in v['pieces'].items() if c >= 3}, 'pawns': {p: c for p, c in v['pawns'].items() if c >= 3}, 'visits': {p: c for p, c in v.get('visits', {}).items() if c >= 3}} for k, v in sorted(structs.items())},
    'shapes': {k: {'games': v['games'], 'firstMove': dict(v['firstMove'])} for k, v in sorted(shapes.items()) if v['games'] >= 20},
    'nd5': nd5,
    'balances': dict(sorted(bal.items())),
    'openSicilian': {k: v for k, v in sorted(op.items()) if v[0] >= 100},
}
json.dump(res, open(out, 'w'), separators=(',', ':'))
print('games', n, 'structures', {k: v['games'] for k, v in structs.items()}, 'nd5', nd5, 'openSicilian', len(res['openSicilian']))
