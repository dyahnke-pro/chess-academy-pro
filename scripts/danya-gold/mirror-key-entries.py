#!/usr/bin/env python3
"""The mirror key as the decider reads it: every keyed sentence (said whole, corrected, or said
without his why) with his order (the second he says it) and the boards he said it on (mirror_boards.py:
the game ply, the line board, the probe board — a keyed sentence passes only there, mirrorKey.ts).
usage: [BENCH=<bench dir>] mirror-key-entries.py <video> <out.json>"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from mirror_boards import boards_of
V = sys.argv[1]; v = V.lstrip('-'); R = 'audit-reports/mirror/'
K = json.load(open(f'{R}mirror--{v}.json'))['ideas']
m = {str(r['id']): r for r in json.load(open(f'{R}map--{v}.json'))['records']}
B = boards_of(V)
# `alts`: the same idea in the other surface's words on the same board (Review and Learn rotate or read
# the engine at their own depth), each a keyed sentence of its own with the idea's order and boards.
out = [{'text': t, 'order': m[k]['t'], 'boards': B.get(k), 'id': k} for k, x in K.items()
       if x['verdict'] in ('whole', 'corrected', 'no-why') and (x.get('coach') or {}).get('text') and k in m
       for t in [x['coach']['text'], *x['coach'].get('alts', [])]]
json.dump(out, open(sys.argv[2], 'w'), indent=1, ensure_ascii=False)
print(len(out), 'entries,', sum(1 for e in out if e['boards'] is None), 'with no board')
