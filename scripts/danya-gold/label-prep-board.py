#!/usr/bin/env python3
"""Board-idea label prep: every board idea graded partial/missing with no builder row, plus a 10%
sample of matches (seeded), with the facts on its board (final re-grade): every fact naming a move
or square the idea names, then the 25 others closest in words. -> audit-reports/danya-board-label-input-<r>.json"""
import json, glob, sys, re, random
ROOT = __file__.rsplit('/scripts/', 1)[0]
rn = sys.argv[1]
SKIP = {'practical', 'principle', 'habit', 'history', 'other-game', 'other'}
fam = lambda c: ':'.join(c.split(':')[:2])
SQ = re.compile(r'\b([a-h][1-8])\b'); MV = re.compile(r"(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8])")
STOP = set("the a an and or of to in on is it its that this for with your their you they be as at by from not no but if so are was can has have will one more".split())
rowed = set()
for f in glob.glob(f'{ROOT}/scripts/danya-gold/fires-*.json'):
    for r in json.load(open(f)): rowed.add(r['id'])
grades = {x['id']: x['grade'] for x in json.load(open(f'{ROOT}/audit-reports/danya-grade-final-{rn}.json'))}
READ = {}
for p in glob.glob(f'{ROOT}/audit-reports/danya-grade-final-{rn}.*.jsonl'):
    for l in open(p):
        try: r = json.loads(l); READ[r['id']] = r
        except Exception: pass
rnd = random.Random(7); out = []
# every match too (the 10% sample on games 26-30 found the word grader's "match" fully right only 43-74% of the time)
DONE = set()
for bp in glob.glob(f'{ROOT}/audit-reports/danya-board-labels-{rn}*.json'):
    DONE |= {e['id'] for e in json.load(open(bp))}
for j in json.load(open(f'{ROOT}/audit-reports/danya-grade-jobs-{rn}.json')):
    i = j['id']; g = grades.get(i)
    if j.get('kind') in SKIP or i in rowed: continue
    if i in DONE: continue
    if g not in ('partial', 'missing', 'match'): continue
    idea = j['idea'] or ''
    names = {m.lower() for m in MV.findall(idea.replace('…', ''))} | set(SQ.findall(idea))
    words = {w for w in re.findall(r"[a-z]+", idea.lower()) if w not in STOP and len(w) > 2}
    facts, seen = [], set()
    for a, b in j['pairs']:
        for f in READ.get(f'{a}|{b}', {}).get('facts', []):
            if f['text'] in seen: continue
            seen.add(f['text'])
            facts.append({'move': b, 'computer': f['computer'], 'families': sorted({fam(c) for c in f.get('claims', []) if c}), 'text': f['text'][:300]})
    t = lambda f: f['text'].lower().replace('…', '')
    named = [f for f in facts if any(n in t(f) for n in names)]
    rest = sorted([f for f in facts if f not in named], key=lambda f: -len(words & set(re.findall(r"[a-z]+", t(f)))))
    out.append({'id': i, 'kind': j.get('kind'), 'grade': g, 'idea': idea, 'fen': j['fen'], 'moves': [b for _, b in j['pairs']], 'facts': named[:40] + rest[:25]})
json.dump(out, open(f'{ROOT}/audit-reports/danya-board-label-input-{rn}.json', 'w'), indent=1, ensure_ascii=False)
from collections import Counter
print(rn, len(out), Counter(x['grade'] for x in out), sum(len(x['facts']) for x in out), 'facts')
