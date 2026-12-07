"""Engine reads for the try gold boards: every legal move of each board read
once at depth 12 (Stockfish), White's seat, the move's PV. Offline only; the
result is a test fixture (src/test/fixtures/try-gold-reads.json).
Usage: python3 scripts/danya-gold/try-reads.py boards.json out.json"""
import json, sys, chess, chess.engine
boards = json.load(open(sys.argv[1])); out_path = sys.argv[2]
try: out = json.load(open(out_path))
except Exception: out = {}
eng = chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish')
eng.configure({'Threads': 1, 'Hash': 64})
for n, fen in enumerate(boards):
    if fen in out: continue
    b = chess.Board(fen); rows = []
    for m in b.legal_moves:
        info = eng.analyse(b, chess.engine.Limit(depth=12), root_moves=[m])
        sc = info['score'].white()
        rows.append({'evaluation': sc.score() if sc.mate() is None else 0, 'mate': sc.mate(),
                     'moves': [x.uci() for x in info.get('pv', [m])][:12]})
    mover = 1 if b.turn else -1
    rows.sort(key=lambda r: -mover * (r['evaluation'] if r['mate'] is None else (100000 - abs(r['mate'])) * (1 if r['mate'] > 0 else -1)))
    out[fen] = rows
    json.dump(out, open(out_path, 'w'))
    print(n + 1, '/', len(boards), fen, flush=True)
eng.quit()
