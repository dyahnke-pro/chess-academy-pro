#!/usr/bin/env python3
"""THE FREE GRADER, step 0: per gold idea, the (board, move) pairs to read — the exact board
with each move his idea is about that is legal there; and the move that MADE the board, read on
the board before it (from the game bank), since he often talks about the move just played.
  python3 -I scripts/danya-gold/grade-jobs.py <gold-dir> <out.json>"""
import json, glob, re, sys, chess
key = lambda f: ' '.join(f.split()[:4])
TOK = re.compile(r"(?:\.\.\.|…)?(?<![\w-])(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?)")
def leg(fen, s):
    try: b = chess.Board(fen); return b.san(b.parse_san(s))
    except Exception: return None
jobs = []
for p in sorted(glob.glob(sys.argv[1] + '/*.json')):
    v = p.rsplit('/', 1)[1][:-5]
    try: games = json.load(open(f'/tmp/bank-boards/{v}.json'))['games']
    except Exception: games = []
    prev = {}
    for g in games:
        mv = g['moves']
        for k in range(1, len(mv)):
            a = chess.Board(mv[k-1]['fen'])
            for m in a.legal_moves:
                b = a.copy(); b.push(m)
                if key(b.fen()) == key(mv[k]['fen']): prev[key(mv[k]['fen'])] = (mv[k-1]['fen'], a.san(m)); break
    for n, i in enumerate(json.load(open(p))['ideas']):
        fen = i.get('fen')
        if not fen: continue
        named = [m.group(1) for m in TOK.finditer(i.get('idea', ''))] + list(i.get('moves') or [])
        pairs = []
        for s in [i.get('san')] + named:
            if s and (x := leg(fen, s)) and [fen, x] not in pairs: pairs.append([fen, x])
        if key(fen) in prev:
            pf, ps = prev[key(fen)]
            if [pf, ps] not in pairs: pairs.append([pf, ps])
        for s in [i.get('san')] + named:
            if key(fen) in prev and s and (x := leg(prev[key(fen)][0], s)) and [prev[key(fen)][0], x] not in pairs: pairs.append([prev[key(fen)][0], x])
        jobs.append({'id': f'{v}#{n}', 'idea': i.get('idea'), 'kind': i.get('kind'), 'fen': fen, 'pairs': pairs})
json.dump(jobs, open(sys.argv[2], 'w'))
print(len(jobs), 'ideas;', sum(1 for j in jobs if not j['pairs']), 'with no board-move pair')
