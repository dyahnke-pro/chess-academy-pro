#!/usr/bin/env python3
"""NAMED-MOVE READS for the benchmark (lead ruling 2026-12-08): every board
where he names a move gets the same wide + fan read as the try reads below, so
`namedMovePrice` can price the named move from the reads in hand. The bench's
items hold no held-out video (the lead keeps that list; never name one here).

Based on: TRY READS for the benchmark (rows 1-2, lead ruling 2026-12-08): the app's
own weighing read (`gameAnalysisService.weighedReads`) is one wide read of
every legal move at depth 10, from which the human model picks the moves a
player weighs, and one fan reading each of those. Here, per board read by an
open rows-1/2 idea: `wide` = every legal move at depth 10 and `fan` = every
legal move at depth 12 (MultiPV = all legal: each line is that first move's
own best line, what a searchmoves fan returns). The measure test picks the
candidates with the app's `candidateMoves` and feeds ONLY their fan lines as
`reads.weigh` — the benchmark sees no move the app would not read.

  python3 -I scripts/danya-gold/named-reads.py   (resumable; appends)
"""
import json, os, chess, chess.engine
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'data/danya-build-benchmark/try-reads.jsonl')
key = lambda f: ' '.join(f.split()[:4])
items = json.load(open(os.path.join(ROOT, 'data/danya-build-benchmark/items.json')))
fens = {}
for it in items:
    for m in it['moves']:
        if m['role'] == 'named':
            fens.setdefault(key(m['fenBefore']), m['fenBefore'])
done = set()
if os.path.exists(OUT):
    for l in open(OUT):
        try: done.add(key(json.loads(l)['fen']))
        except Exception: pass
eng = chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish')
eng.configure({'Threads': 1, 'Hash': 64})
def read(b, depth):
    n = b.legal_moves.count()
    out = []
    for i in eng.analyse(b, chess.engine.Limit(depth=depth), multipv=n):
        if 'pv' not in i or not i['pv']: continue
        s = i['score'].white()
        out.append({'uci': [m.uci() for m in i['pv'][:12]], 'cp': s.score(), 'mate': s.mate()})
    return out
with open(OUT, 'a') as f:
    for k, fen in fens.items():
        if k in done: continue
        b = chess.Board(fen)
        if b.is_game_over() or b.legal_moves.count() < 2: continue
        f.write(json.dumps({'fen': fen, 'wide': read(b, 10), 'fan': read(b, 12)}) + '\n'); f.flush()
eng.quit()
