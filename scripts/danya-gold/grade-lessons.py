#!/usr/bin/env python3
"""THE LESSON GRADER (no model). Lessons, habits and practical ideas name no move, so word
overlap cannot grade them. Instead each lesson is matched by its CLAIM KEY: the stable key a
computer stamps on the fact (situationLesson's lesson name, the habit's kind, the clock read…).

Labels: every fires row (no status) on a lesson/habit/practical idea gives idea -> family, where
the family is the first two segments of the claim key of the fact on the row's board that says
the row's claim.  Then, over freshly graded facts (danyaGrade.measure, with claims):
  hit    — the family fires on the idea's own board (any of its pairs)
  noise  — boards where the family fires but no labelled idea of that family sits
Run:  python3 -I scripts/danya-gold/grade-lessons.py r1 r2 … (raw files audit-reports/danya-grade-raw-<r>.*.jsonl,
jobs audit-reports/danya-grade-jobs-<r>.json); writes audit-reports/danya-lesson-grade.json"""
import json, glob, sys, collections, os
ROOT = __file__.rsplit('/scripts/', 1)[0]
LESSON_KINDS = {'practical', 'principle', 'habit'}
norm = lambda t: t.lower().replace('…', '').replace('...', '').strip()
fam = lambda c: ':'.join(c.split(':')[:2])
rows = collections.defaultdict(list)
for f in glob.glob(f'{ROOT}/scripts/danya-gold/fires-*.json'):
    for r in json.load(open(f)):
        if not r.get('status'): rows[r['id']].append(r)
READ, JOBS = {}, {}
for rn in sys.argv[1:]:
    for p in glob.glob(f"{ROOT}/audit-reports/danya-grade-{os.environ.get('RAW', 'raw')}-{rn}.*.jsonl"):
        for l in open(p):
            try: r = json.loads(l)
            except Exception: continue
            READ[r['id']] = r
    for j in json.load(open(f'{ROOT}/audit-reports/danya-grade-jobs-{rn}.json')): JOBS[j['id']] = j
def facts_of(j): return [f for a, b in j['pairs'] for f in READ.get(f'{a}|{b}', {}).get('facts', [])]
labels = {}; unlabelled = 0; nokey = []
for i, j in JOBS.items():
    if j.get('kind') not in LESSON_KINDS: continue
    fams = set()
    for r in rows.get(i, []):
        board = r.get('readFen') or r['fen']
        fs = READ.get(f"{board}|{r['san']}", {}).get('facts', []) or facts_of(j)
        for f in fs:
            if f['computer'] == r['computer'] and norm(r['claim']) in norm(f['text']):
                fams |= {fam(c) for c in f.get('claims', []) if c} or {f['computer']}
    if fams: labels[i] = fams
    elif rows.get(i): nokey.append(i)
    else: unlabelled += 1
# Labels from the labeller (audit-reports/danya-labels-<r>.json): a family, "none" (a lesson no
# computer says yet) or "remark" (not chess teaching, out of the lesson count).
none_ids, remark_ids = set(), set()
for rn in sys.argv[1:]:
    p = f'{ROOT}/audit-reports/danya-labels-{rn}.json'
    if not os.path.exists(p): continue
    for e in json.load(open(p)):
        if e['id'] not in JOBS or e['id'] in labels: continue
        lab = e.get('label') or 'none'
        if lab == 'remark': remark_ids.add(e['id'])
        elif lab == 'none': none_ids.add(e['id'])
        else: labels[e['id']] = {lab.replace('computer:', '')}
unlabelled = sum(1 for i, j in JOBS.items() if j.get('kind') in LESSON_KINDS and i not in labels and i not in none_ids and i not in remark_ids and i not in nokey)
hits = collections.Counter(); seen = collections.Counter(); board_has = collections.defaultdict(set)
for i, fams in labels.items():
    j = JOBS[i]; on = {fam(c) for f in facts_of(j) for c in f.get('claims', [])} | {f['computer'] for f in facts_of(j)}
    for fm in fams:
        seen[fm] += 1; hits[fm] += fm in on
    for a, b in j['pairs']:
        for fm in fams: board_has[fm].add(f'{a}|{b}')
fires_on = collections.defaultdict(set)
for k, r in READ.items():
    for f in r.get('facts', []):
        for c in f.get('claims', []) or []: fires_on[fam(c)].add(k)
fams_all = sorted(set(seen), key=lambda x: -seen[x])
out = []
for fm in fams_all:
    on = fires_on.get(fm, set()); noise = len(on - board_has[fm])
    out.append({'family': fm, 'ideas': seen[fm], 'hit': hits[fm], 'boards_fired': len(on), 'noise_boards': noise, 'boards': len(READ)})
lesson_ideas = sum(1 for j in JOBS.values() if j.get('kind') in LESSON_KINDS)
hit_ideas = sum(1 for i, fams in labels.items() if any(fm in ({fam(c) for f in facts_of(JOBS[i]) for c in f.get('claims', [])} | {f['computer'] for f in facts_of(JOBS[i])}) for fm in fams))
print(f'lesson/habit/practical ideas: {lesson_ideas}; remarks {len(remark_ids)}; said by a computer {len(labels)} (on his board: {hit_ideas}); not computed yet {len(none_ids)}; rows without a key {len(nokey)}; unlabelled {unlabelled}')
for o in out[:40]: print(f"  {o['family']:<40} ideas {o['ideas']:>3} hit {o['hit']:>3}  fires on {o['boards_fired']:>4}/{o['boards']} boards, {o['noise_boards']} where he is silent")
json.dump({'ideas': lesson_ideas, 'remarks': len(remark_ids), 'none': len(none_ids), 'labelled': len(labels), 'hit': hit_ideas, 'nokey': nokey, 'families': out}, open(f'{ROOT}/audit-reports/danya-lesson-grade.json', 'w'), indent=1)
