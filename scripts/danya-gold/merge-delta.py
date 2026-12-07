#!/usr/bin/env python3
"""Merge a full benchmark facts run with delta rows (a delta measure's rows:
the changed computers' facts on the same moves) into one facts file for
bench-hand.py.   merge-delta.py <base.jsonl> <delta.jsonl>... > merged.jsonl"""
import json, sys
rows = {}
order = []
for l in open(sys.argv[1]):
    if l.strip():
        r = json.loads(l); rows[r['id']] = r; order.append(r['id'])
for f in sys.argv[2:]:
    for l in open(f):
        if not l.strip():
            continue
        d = json.loads(l)
        if d['id'] not in rows:
            continue
        rows[d['id']]['moves'] = rows[d['id']]['moves'] + d['moves']
for i in order:
    print(json.dumps(rows[i]))
