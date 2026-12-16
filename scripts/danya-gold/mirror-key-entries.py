#!/usr/bin/env python3
"""The mirror key as the decider reads it: every keyed sentence (said whole, corrected, or said
without his why) with his order (the second he says it). usage: mirror-key-entries.py <video> <out.json>"""
import json, sys
V = sys.argv[1]; R = 'audit-reports/mirror/'
K = json.load(open(f'{R}mirror-{V}.json'))['ideas']
m = {str(r['id']): r for r in json.load(open(f'{R}map-{V}.json'))['records']}
out = [{'text': v['coach']['text'], 'order': m[k]['t']} for k, v in K.items()
       if v['verdict'] in ('whole', 'corrected', 'no-why') and (v.get('coach') or {}).get('text') and k in m]
json.dump(out, open(sys.argv[2], 'w'), indent=1, ensure_ascii=False)
print(len(out))
