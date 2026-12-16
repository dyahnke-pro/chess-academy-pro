#!/usr/bin/env python3
"""THE LABEL TABLE for the fit (README, the road step 3; RESEARCH-decider-composer.md).
One row per (board, computed fact) of a MIRRORED video: the fact's computer and features, and the label —
is it one of his ideas there (its sentence is keyed in mirror-<video>.json), and if so his order (the second
he says it). The decider is fitted on `his`, the composer on `order`, split BY VIDEO, never by board;
the held-out videos (docs/danya-build/held-out.json) never enter this table.
usage: label-table.py <video> <walk.jsonl>[,<walk-lines.jsonl>,…] → audit-reports/fit/labels-<video>.jsonl"""
import json, sys, os, re
V = sys.argv[1]; R = 'audit-reports/mirror/'
HELD = {'KNwKz9Ssi8c', 'Y-a6cV08zDM', 'lLkqjBOGgek'}
if V in HELD: sys.exit('held-out video: never labelled for the fit')
K = json.load(open(f'{R}mirror-{V}.json'))['ideas']
m = {str(r['id']): r for r in json.load(open(f'{R}map-{V}.json'))['records']}
norm = lambda t: re.sub(r'\s+', ' ', t).strip()
keyed = {}
for k, v in K.items():
    c = v.get('coach') or {}
    if v['verdict'] in ('whole', 'corrected', 'no-why') and c.get('text') and k in m:
        t = norm(c['text']); keyed[t] = min(keyed.get(t, 1e9), m[k]['t'])
os.makedirs('audit-reports/fit', exist_ok=True)
out = open(f'audit-reports/fit/labels-{V}.jsonl', 'w'); n = pos = 0
for f in sys.argv[2].split(','):
    for line in open(f):
        r = json.loads(line)
        board = f"ply {r['ply']}" if 'ply' in r else f"line {r.get('ids') or r.get('id')}"
        for x in r.get('all') or []:
            if isinstance(x, str): x = {'computer': 'tryLines', 'text': x}
            t = norm(x['text']); his = t in keyed
            out.write(json.dumps({'video': V, 'board': board, **{k: x.get(k) for k in ('computer', 'idea', 'kind', 'weight', 'stakes', 'source', 'restates')},
                                  'squares': len(x.get('squares') or []), 'text': x['text'], 'his': his, 'order': keyed.get(t)}) + '\n')
            n += 1; pos += his
print(f'{n} rows, {pos} his ({len(keyed)} keyed sentences)')
