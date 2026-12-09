# Builder b1 (r6): each idea's read board and move — the gold fen when the move is legal on it,
# else the board before the move from the game clocks. Writes /tmp/r6map.json and /tmp/r6fens.json.
import json, chess, sys
B = sys.argv[1]
w = json.load(open('scripts/danya-gold/work-b1r6.json'))
c = json.load(open(B + '/clocks.json'))
key = lambda f: ' '.join(f.split()[:4])
idx = {}
for v, gs in c.items():
    for g in gs:
        ms = g['moves']
        for i, m in enumerate(ms):
            if i: idx.setdefault((v, key(m['fen'])), []).append((m['san'], ms[i-1]['fen'], i))
out = {}; miss = 0
for i in w:
    v = i['id'].split('#')[0]
    b = chess.Board(i['fen'])
    try:
        b.parse_san(i['moves'][0]); out[i['id']] = {'readFen': None, 'san': i['moves'][0]}
    except Exception:
        h = [x for x in idx.get((v, key(i['fen'])), []) if x[0] == i['moves'][0]] or idx.get((v, key(i['fen'])), [])
        if h: out[i['id']] = {'readFen': h[0][1], 'san': h[0][0], 'ply': h[0][2]}
        else: miss += 1
json.dump(out, open('/tmp/r6map.json', 'w'))
fens = sorted({(o['readFen'] or next(i['fen'] for i in w if i['id'] == k)) for k, o in out.items()})
json.dump(fens, open('/tmp/r6fens.json', 'w'))
print(len(out), 'mapped', miss, 'unmapped', len(fens), 'boards')
