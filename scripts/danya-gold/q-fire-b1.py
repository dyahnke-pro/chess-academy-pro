# Board-none queue rows (Builder b1): one row per idea, read on its pair
# (fenBefore, san) from the queue. Args: id san computer claim  |  id san excluded "<why>".
# Writes scripts/danya-gold/fires-b1-queue.json; replaces the id's row in place.
import json, sys, os
Q = '/home/claude/wt-r1/audit-reports/danya-queue-board-none.json'
OUT = 'scripts/danya-gold/fires-b1-queue.json'
items = {i['id']: i for i in json.load(open(Q))}
id_, san = sys.argv[1], sys.argv[2]
i = items[id_]
pair = next(p for p in i['pairs'] if p[1] == san)
# Several pairs can share a SAN (both seats): take the one whose dump kept the claim.
import glob
if len(sys.argv) > 4 and sys.argv[3] not in ('excluded', 'board-doubt'):
    for f in glob.glob('/tmp/qdump-*.jsonl'):
        for l in open(f):
            j = json.loads(l)
            if j['id'] == id_ and j['san'] == san and any(sys.argv[4] in x['t'] for x in j['review']):
                pair = [j['fen'], san]
bench = f"data/danya-build-benchmark-{i['round']}/seats.json"
seats = json.load(open(bench)) if os.path.exists(bench) else {}
row = {'video': id_.split('#')[0], 'id': id_, 'idea': i['idea'], 'fen': pair[0], 'san': san, 'student': seats.get(id_.split('#')[0], 'w')}
if sys.argv[3] in ('excluded', 'board-doubt'):
    row.update({'computer': '(not built)', 'claim': '(not built)', 'status': sys.argv[3], 'why': sys.argv[4]})
else:
    row.update({'computer': sys.argv[3], 'claim': sys.argv[4], 'note': f"Board-none queue ({i['kind']}): read on its pair {pair[0]} / {san}."})
rows = json.load(open(OUT)) if os.path.exists(OUT) else []
rows = [r for r in rows if r['id'] != id_] + [row]
json.dump(rows, open(OUT, 'w'), indent=1, ensure_ascii=False)
print(OUT, id_, row.get('status', 'FIRE'))
