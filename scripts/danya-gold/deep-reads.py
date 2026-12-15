#!/usr/bin/env python3
"""DEEP READS (depth 20, MultiPV 5) for a list of boards, appended to <out> in the shape of reads.jsonl.
Resumable: a board already in <out> is skipped. usage: python3 -I deep-reads.py <fens.json> <out.jsonl> [depth]"""
import json, os, sys, chess, chess.engine
fens = json.load(open(sys.argv[1])); out = sys.argv[2]; depth = int(sys.argv[3]) if len(sys.argv) > 3 else 20
key = lambda f: ' '.join(f.split()[:4])
done = set()
if os.path.exists(out):
    for l in open(out):
        if l.strip(): done.add(key(json.loads(l)['fen']))
eng = chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish'); eng.configure({'Threads': 1, 'Hash': 256})
todo = [f for f in fens if key(f) not in done]
for n, fen in enumerate(todo):
    b = chess.Board(fen)
    if b.is_game_over(): continue
    lines = []
    for i in eng.analyse(b, chess.engine.Limit(depth=depth), multipv=5):
        s = i['score'].white()
        lines.append({'uci': [m.uci() for m in i.get('pv', [])][:12], 'cp': s.score(), 'mate': s.mate()})
    with open(out, 'a') as f: f.write(json.dumps({'fen': fen, 'depth': depth, 'lines': lines}) + '\n')
    print(f'deep {n + 1} / {len(todo)}', flush=True)
eng.quit(); print('DONE', flush=True)
