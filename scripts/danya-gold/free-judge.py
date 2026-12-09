#!/usr/bin/env python3
"""THE FREE JUDGE (David 2026-12-08: "The test is wrong. We can do it for free").
No model. Each gold idea is judged by the builders' own fires rows (fires-b*.json):
a row names the computer and the exact claim it must say for that idea.
  calculated = a fact of that computer on the idea's board carries the claim (either register)
  said       = that fact is kept by the decider
An idea with no row, or a row with a status (excluded / board-doubt / depth-dependent),
is reported as such — never guessed.
  python3 -I scripts/danya-gold/free-judge.py <rerun.jsonl ...>
"""
import json, glob, sys, collections
ROOT = __file__.rsplit('/scripts/', 1)[0]
rows = {}
for f in sorted(glob.glob(f'{ROOT}/scripts/danya-gold/fires-b*.json')):
    for r in json.load(open(f)): rows.setdefault(r['id'], []).append(r)
facts = {}
for p in sys.argv[1:]:
    for l in open(p):
        x = json.loads(l); facts[x['id']] = x
gold = {}
for p in glob.glob(f'{ROOT}/data/danya-gold-r1/*.json'):
    v = p.rsplit('/', 1)[1][:-5]
    for n, i in enumerate(json.load(open(p))['ideas']): gold[f'{v}#{n}'] = i
out = []; cnt = collections.Counter()
for gid, i in gold.items():
    if gid not in facts: continue
    rs = rows.get(gid)
    if not rs: v = 'no-computer-row'
    elif all(r.get('status') for r in rs): v = 'status:' + rs[0]['status']
    else:
        calc = said = False
        for r in rs:
            if r.get('status'): continue
            claim = r['claim'].lower()
            for m in facts[gid]['moves']:
                for reg in ('live', 'review'):
                    for f in (m.get(reg) or {}).get('facts', []):
                        if f.get('computer') == r['computer'] and claim in f.get('text', '').lower():
                            calc = True; said = said or bool(f.get('kept'))
        v = 'said' if said else ('calculated-not-said' if calc else 'row-but-not-calculated')
    cnt[v] += 1; out.append({'id': gid, 'verdict': v, 'idea': i['idea']})
print(f'ideas judged: {sum(cnt.values())}'); [print(f'  {k}: {c}') for k, c in cnt.most_common()]
json.dump(out, open(f'{ROOT}/audit-reports/danya-free-judge-r1.json', 'w'), indent=1)
