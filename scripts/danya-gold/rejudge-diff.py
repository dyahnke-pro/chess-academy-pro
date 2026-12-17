"""Second-run helper for a mirrored video: (1) every judged coach.text that was said/computed in run 1
is looked up again in run 2 (lost texts are printed — a regression); (2) for every open row (opinion
test applied), the sentences run 2 computes near the row's board that run 1 did not, for the judge to read.
usage: python3 scripts/danya-gold/rejudge-diff.py <video> <walk v1> <walk v2> [<lines v1> <lines v2>] [<probe v1> <probe v2>]"""
import json, sys, os
V = sys.argv[1]
MIR = os.path.join(os.path.dirname(__file__), '..', '..', 'audit-reports', 'mirror')
J = json.load(open(os.path.join(MIR, f'mirror--{V}.json')))['ideas']
OP = json.load(open(os.path.join(MIR, f'opinion-{V}.json')))
mp = json.load(open(os.path.join(MIR, f'map--{V}.json'))); REC = {str(r['id']): r for r in (mp.get('records') or mp['ideas'])}
def rows(p): return [json.loads(l) for l in open(p)] if p and os.path.exists(p) else []
def texts(r):
    out = set()
    for k in ('said', 'saidLive', 'held', 'heldLive', 'all'):
        for x in r.get(k) or []: out.add(x['text'])
    return out
w1, w2 = rows(sys.argv[2]), rows(sys.argv[3])
l1 = rows(sys.argv[4]) if len(sys.argv) > 4 else []; l2 = rows(sys.argv[5]) if len(sys.argv) > 5 else []
p1 = rows(sys.argv[6]) if len(sys.argv) > 6 else []; p2 = rows(sys.argv[7]) if len(sys.argv) > 7 else []
byply = lambda W: {r['ply']: texts(r) for r in W}
B1, B2 = byply(w1), byply(w2)
ALL2 = set().union(*B2.values()) if B2 else set()
for r in l2: ALL2 |= texts(r)
for r in p2: ALL2 |= {x['text'] for x in r.get('said') or []}
lost = []
for k, j in J.items():
    if j['verdict'] in ('whole', 'corrected', 'no-why') and (j.get('coach') or {}).get('text'):
        t = j['coach']['text']
        if t not in ALL2: lost.append((k, j['verdict'], j['coach'].get('ply'), j['coach'].get('computer'), t))
print(f'== run-1 judged texts not found anywhere in run 2: {len(lost)}')
for x in lost: print('  ', x)
print('\n== open rows: new sentences in run 2')
for k, o in OP.items():
    if o['class'] == 'opinion' or o['new_verdict'] in ('whole', 'corrected', 'set-aside', 'wait-map'): continue
    rec = REC[k]; ply = rec['board'].get('ply')
    new = set()
    if ply:
        for p in (ply - 1, ply, ply + 1): new |= B2.get(p, set()) - B1.get(p, set())
    for r in l2:
        if int(k) in (r.get('ids') or []):
            old = set().union(*[texts(x) for x in l1 if int(k) in (x.get('ids') or [])]) if l1 else set()
            new |= texts(r) - old
    for r in p2:
        if str(r.get('id')) == k:
            old = {x['text'] for y in p1 if str(y.get('id')) == k for x in y.get('said') or []}
            new |= {x['text'] for x in r.get('said') or []} - old
    print(f"\n#{k} [{rec.get('section')}] ply {ply} {o['new_verdict']} | {rec['gist']}")
    for t in sorted(new): print('    +', t)
