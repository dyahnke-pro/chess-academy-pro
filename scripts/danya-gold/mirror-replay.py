#!/usr/bin/env python3
"""THE KEY, RE-CHECKED AGAINST A FRESH RECORDING. For every keyed sentence in
mirror--<video>.json, look for the same computer's sentence in the new walk /
probe / line-board files: same = confirmed, changed = shown for re-judging,
gone = flagged. The key is only as good as the code that still says it.
usage: mirror-replay.py <video> <walk.jsonl> [<probe.jsonl> <walk-lines.jsonl>]  → replay--<video>.json"""
import json, re, sys
vid = sys.argv[1]; D = 'audit-reports/mirror'
key = json.load(open(f'{D}/mirror--{vid}.json'))['ideas']
tok = lambda t: set(re.findall(r'[A-Za-z0-9+…]+', t))
pool = {}  # computer -> [(where, text)]
def add(where, x): pool.setdefault(x.get('computer') or '?', []).append((where, x['text']))
for l in open(sys.argv[2]):
    r = json.loads(l)
    for x in r['all']: add(f"ply {r['ply']}", x)
for f in sys.argv[3:]:
    for l in open(f):
        r = json.loads(l)
        for x in r.get('all') or r.get('said') or []:
            if isinstance(x, str): x = {'computer': 'tryLines', 'text': x}
            add('line/probe', x)
out = {}; n = {'same': 0, 'changed': 0, 'gone': 0}
for i, v in key.items():
    c = v.get('coach')
    if not c or not c.get('text'): continue
    best = (0.0, None, None); a = tok(c['text'])
    for where, t in pool.get(c.get('computer') or '?', []) + ([] if c.get('computer') else [w for ws in pool.values() for w in ws]):
        if t == c['text']: best = (1.0, where, t); break
        b = tok(t); s = len(a & b) / max(1, len(a | b))
        if s > best[0]: best = (s, where, t)
    st = 'same' if best[0] == 1.0 else 'changed' if best[0] >= 0.5 else 'gone'
    n[st] += 1
    if st != 'same': out[i] = {'state': st, 'verdict': v['verdict'], 'was': c['text'], 'now': best[2], 'where': best[1], 'score': round(best[0], 2)}
json.dump(out, open(f'{D}/replay--{vid}.json', 'w'), indent=1, ensure_ascii=False)
print(n, '→', f'{D}/replay--{vid}.json')
