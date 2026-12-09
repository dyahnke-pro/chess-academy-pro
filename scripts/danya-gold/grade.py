#!/usr/bin/env python3
"""THE FREE GRADER, step 2: grade each gold idea against every computer's facts on its board.
No model. An idea is matched on what it NAMES and what KIND of claim it is:
  exact   — a builder's fires row for this idea: its computer says its claim
  match   — a fact names the same move(s)/square(s) the idea names AND speaks the idea's kind
  partial — a fact names the same move/square, or speaks the kind with no move to anchor it
  missing — nothing on the board addresses it
Kinds map to the words a fact of that kind uses (KIND_WORDS). Per idea the best facts are kept
for the gap list.  python3 -I scripts/danya-gold/grade.py <facts.jsonl ...>"""
import json, glob, re, sys, collections
ROOT = __file__.rsplit('/scripts/', 1)[0]
SQ = re.compile(r'\b([a-h][1-8])\b')
MV = re.compile(r"(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8])")
KIND_WORDS = {
  'plan': ['plan', 'aim', 'head', 'route', 'prepare', 'next', 'push', 'storm', 'break', 'bring', 'goes to', 'toward'],
  'tactic-found': ['fork', 'pin', 'skewer', 'discover', 'wins', 'mate', 'traps', 'double check', 'hangs', 'falls', 'takes'],
  'threat-made': ['threat', 'hits', 'attacks', 'wins', 'mate', 'goes after'],
  'threat-answered': ['stops', 'guards', 'defends', 'covers', 'blocks', 'saves', 'answers'],
  'why-not-move': ['fails', 'loses', 'runs into', 'walks into', 'not', 'drops', 'lets', 'would', 'if '],
  'decision-weight': ['choice', 'equally', 'decision', 'either', 'only move', 'better', 'best', 'both'],
  'evaluation': ['winning', 'better', 'equal', 'level', 'up', 'down', 'ahead', 'edge', 'advantage', 'lost', 'clearly'],
  'move-purpose': ['to ', 'so ', 'clears', 'develops', 'supports', 'prepares', 'guards', 'gets', 'brings', 'opens'],
  'opening-name': ['opening', 'defense', 'defence', 'gambit', 'variation', 'theory', 'main move', 'book', 'line'],
}
norm = lambda t: t.lower().replace('…', '').replace('...', '')
rows = collections.defaultdict(list)
for f in glob.glob(f'{ROOT}/scripts/danya-gold/fires-b*.json'):
    for r in json.load(open(f)):
        if not r.get('status'): rows[r['id']].append(r)
out = []; cnt = collections.Counter(); bykind = collections.defaultdict(collections.Counter)
READ = {}
for p in sys.argv[1:]:
    for l in open(p):
        r = json.loads(l); READ[r['id']] = r
import os
for x in json.load(open(os.environ.get('GRADE_JOBS', f'{ROOT}/audit-reports/danya-grade-jobs-r1.json'))):
    if x['pairs'] and not all(f'{a}|{b}' in READ for a, b in x['pairs']): continue
    x['reads'] = [READ[f'{a}|{b}'] for a, b in x['pairs']]
    if True:
        idea = x['idea'] or ''; kind = x.get('kind') or ''
        facts = [(r['san'], f) for r in x['reads'] for f in r.get('facts', [])]
        mvs = {m.lower() for m in MV.findall(idea.replace('…', '').replace('...', ''))}
        sqs = set(SQ.findall(idea))
        words = KIND_WORDS.get(kind, [])
        grade = 'missing'; best = []
        if any(any(f['computer'] == r['computer'] and norm(r['claim']) in norm(f['text']) for _, f in facts) for r in rows.get(x['id'], [])):
            grade = 'exact'
        else:
            scored = []
            for san, f in facts:
                t = norm(f['text'])
                names = sum(1 for m in mvs if m in t) + sum(1 for s in sqs if s in t)
                speaks = any(w in t for w in words)
                s = (2 if names and speaks else 1 if (names or (speaks and not (mvs or sqs))) else 0)
                if s: scored.append((s, names, f['computer'], f['text']))
            scored.sort(key=lambda z: (-z[0], -z[1]))
            if scored: grade = 'match' if scored[0][0] == 2 else 'partial'
            best = [{'computer': c, 'text': t} for _, _, c, t in scored[:3]]
        if not x['reads']: grade = 'no-board-move'
        cnt[grade] += 1; bykind[kind][grade] += 1
        out.append({'id': x['id'], 'kind': kind, 'idea': idea, 'grade': grade, 'best': best})
tot = sum(cnt.values())
print(f'ideas graded: {tot}'); [print(f'  {k}: {c} ({100*c/tot:.0f}%)') for k, c in cnt.most_common()]
print('by kind:'); [print(f'  {k or "-"}: ' + ', '.join(f'{g} {c}' for g, c in v.most_common())) for k, v in sorted(bykind.items(), key=lambda z: -sum(z[1].values()))]
json.dump(out, open(os.environ.get('GRADE_OUT', f'{ROOT}/audit-reports/danya-grade-r1.json'), 'w'), indent=1)
