#!/usr/bin/env python3
"""Engine reads for the re-pinned (r1) gold boards of the row-5/8 ideas: a
5-line read (reads.jsonl shape) and the try read (wide d10 + fan d12, the
try-reads.jsonl shape), for each board missing from those files.
  python3 -I scripts/danya-gold/reads-r1-b3.py FEN [FEN ...]
  --file PATH: the FENs one a line.
  --pass FEN: the board where the side to move passes (its null move), 5 lines."""
import json, os, sys, chess, chess.engine
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
R = os.path.join(ROOT, 'data/danya-build-benchmark/reads.jsonl')
T = os.path.join(ROOT, 'data/danya-build-benchmark/try-reads.jsonl')
key = lambda f: ' '.join(f.split()[:4])
have = lambda p: {key(json.loads(l)['fen']) for l in open(p) if l.strip()}
hr, ht = have(R), have(T)
eng = chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish')
eng.configure({'Threads': 1, 'Hash': 64})
def read(b, depth, n):
    out = []
    for i in eng.analyse(b, chess.engine.Limit(depth=depth), multipv=n):
        if 'pv' not in i or not i['pv']: continue
        s = i['score'].white()
        out.append({'uci': [m.uci() for m in i['pv'][:12]], 'cp': s.score(), 'mate': s.mate()})
    return out
PASS = sys.argv[1:2] == ['--pass']
FILE = sys.argv[1:2] == ['--file']
ARGS = [l.strip() for l in open(sys.argv[2]) if l.strip()] if FILE else sys.argv[2 if PASS else 1:]
for fen in ARGS:
    if PASS:
        p = fen.split(' '); fen = ' '.join([p[0], 'b' if p[1] == 'w' else 'w', p[2], '-', '0', '1'])
        if key(fen) not in hr:
            b = chess.Board(fen)
            if b.is_valid() and not b.is_game_over(): open(R, 'a').write(json.dumps({'fen': fen, 'depth': 14, 'lines': read(b, 14, 5)}) + '\n')
        continue
    b = chess.Board(fen)
    if b.is_game_over(): continue
    if key(fen) not in hr:
        open(R, 'a').write(json.dumps({'fen': fen, 'depth': 14, 'lines': read(b, 14, 5)}) + '\n')
    if key(fen) not in ht:
        n = b.legal_moves.count()
        open(T, 'a').write(json.dumps({'fen': fen, 'wide': read(b, 10, n), 'fan': read(b, 12, n)}) + '\n')
eng.quit()
