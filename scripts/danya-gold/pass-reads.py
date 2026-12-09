# THE PASS READS (work-b29 purpose): the purpose computer (`moveIntent`) reads
# what a move stops and prepares against the board with the side to move
# passing, before and after the move. The app reads those where an engine is at
# hand; the bench's facts reader looks them up (`passKey` in
# src/test/danyaFactsOn.ts: the board with the other side to move and no en
# passant). The r4/r5 benches have none, so moveIntent never fires there. This
# adds them (depth 12, MultiPV 5, White-relative, the bench shape), resumable.
# Usage: python3 -I pass-reads.py <bench dir> <items.json …>  (items: {fen, san})
import json, sys, os, chess, chess.engine
key = lambda f: ' '.join(f.split()[:4])
D = sys.argv[1]; RP = os.path.join(D, 'reads.jsonl')
have = set()
for l in open(RP):
    try: have.add(key(json.loads(l)['fen']))
    except Exception: pass
def pass_fen(f):
    p = f.split(); return ' '.join([p[0], 'b' if p[1] == 'w' else 'w', p[2], '-', '0', '1'])
boards = []
for f in sys.argv[2:]:
    for j in json.load(open(f)):
        b = chess.Board(j['fen']); boards.append(pass_fen(b.fen()))
        try: b.push_san(j['san']); boards.append(pass_fen(b.fen()))
        except Exception: pass
e = chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish')
added = 0
with open(RP, 'a') as out:
    for f in boards:
        if key(f) in have: continue
        b = chess.Board(f)
        if not b.is_valid() or b.is_game_over(): continue
        lines = []
        for info in e.analyse(b, chess.engine.Limit(depth=12), multipv=5):
            pv = info.get('pv') or []
            if pv: sc = info['score'].white(); lines.append({'uci': [m.uci() for m in pv], 'cp': sc.score(), 'mate': sc.mate()})
        out.write(json.dumps({'fen': f, 'depth': 12, 'lines': lines}) + '\n'); out.flush()
        have.add(key(f)); added += 1
        if added % 25 == 0: print('added', added, flush=True)
e.quit(); print('done', added)
