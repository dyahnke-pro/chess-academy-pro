#!/usr/bin/env python3
"""Rows 1-2 of COMPUTERS-NEEDED (line verdict, why-not compare): one line per
gold idea of kinds `evaluation` / `why-not-move` in the 5 benchmark games —
the idea, then the produced line that makes the same claim, or MISS + reason.

Statuses are the hand verdicts in scripts/danya-gold/gaps-b1.json (covered /
partial / missing / refuted). Benchmark rows passed as arguments (the
danyaBenchmark measure output) are scanned for the line-verdict claims this
build added (`goes-dry`, `comes-to`), so a fresh run shows the produced line.

  python3 -I scripts/danya-gold/grade-b1.py [facts.jsonl ...]
"""
import json, os, sys, collections

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
gaps = json.load(open(os.path.join(ROOT, 'scripts/danya-gold/gaps-b1.json')))
CLAIMS = ('goes-dry~', 'comes-to~')

produced = collections.defaultdict(list)
for path in sys.argv[1:]:
    for line in open(path):
        if not line.strip():
            continue
        r = json.loads(line)
        for m in r['moves']:
            for surf in ('live', 'review'):
                for f in (m.get(surf) or {}).get('facts', []):
                    if any(c in f['id'] for c in CLAIMS) and f['text'] not in produced[r['id']]:
                        produced[r['id']].append(f['text'])

tot = collections.Counter()
for g in gaps:
    st = g['status']
    tot[(g['row'], st)] += 1
    head = f"[row {g['row']} {st:8}] {g['id']}: {g['idea']}"
    if st == 'covered':
        print(f"{head}\n      -> {g['fact']}")
    else:
        print(f"{head}\n      MISS: {g['fact']}")
    for t in produced.get(g['id'], []):
        print(f"      (line verdict produced) {t}")

print()
for row in (1, 2):
    n = sum(v for (r, _), v in tot.items() if r == row)
    cov = tot[(row, 'covered')]
    ref = tot[(row, 'refuted')] + tot[(row, 'reassigned')]
    print(f"row {row}: covered {cov}/{n} ({100 * cov / n:.0f}%), on the denominator (less refuted, reassigned) {cov}/{n - ref} ({100 * cov / (n - ref):.0f}%); partial {tot[(row, 'partial')]}, missing {tot[(row, 'missing')]}, refuted {ref}")
