#!/usr/bin/env python3
"""VERIFY THE BUILT (David 2026-12-09): for every row the fires check saw fire, put Danya's idea beside
what our computer ACTUALLY said there (audit-reports/danya-fires-proof.jsonl). A labeller marks each
full / partial / none; only 'full' counts as built in the ledger. Skips ids already verified.
python3 -I scripts/danya-gold/label-prep-verify.py -> audit-reports/danya-verify-input.json"""
import json, glob, os
ROOT = __file__.rsplit('/scripts/', 1)[0]
jobs = {}
for jp in glob.glob(f'{ROOT}/audit-reports/danya-grade-jobs-r*.json'):
    for j in json.load(open(jp)): jobs[j['id']] = j
done = set()
for vp in glob.glob(f'{ROOT}/audit-reports/danya-verify-*.json'):
    if vp.endswith('input.json'): continue
    done |= {e['id'] for e in json.load(open(vp))}
seen = {}
paths = [f'{ROOT}/audit-reports/danya-fires-proof.jsonl'] + sorted(glob.glob(f'{ROOT}/audit-reports/fires5-proof-*.jsonl')) + sorted(glob.glob(f'{ROOT}/audit-reports/fires6-proof-*.jsonl'))
for l in (ln for pp in paths if os.path.exists(pp) for ln in open(pp)):
    try: x = json.loads(l)
    except Exception: continue
    if not x.get('id') or x['id'] in done or not x.get('spokenReview'): continue
    j = jobs.get(x['id'], {})
    seen[x['id']] = {'id': x['id'], 'idea': j.get('idea') or x['idea'], 'fen': j.get('fen'), 'moves': j.get('moves'),
                     'computer': x['computer'], 'said': x['said'], 'spokenReview': x['spokenReview'][:12]}
out = list(seen.values())
json.dump(out, open(f'{ROOT}/audit-reports/danya-verify-input.json', 'w'), indent=1, ensure_ascii=False)
print('to verify', len(out), 'already verified', len(done))
