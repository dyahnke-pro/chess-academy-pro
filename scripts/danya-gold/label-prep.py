#!/usr/bin/env python3
"""Label prep for the lesson grader: per unlabelled lesson/habit/practical idea of a round,
the facts said on its board(s) (final re-grade, with claim families). Output
audit-reports/danya-label-input-<r>.json — the labeller picks the family whose fact says the idea."""
import json, glob, sys, collections
ROOT = __file__.rsplit('/scripts/', 1)[0]
rn = sys.argv[1]
LESSON = {'practical', 'principle', 'habit'}
fam = lambda c: ':'.join(c.split(':')[:2])
labelled = set()
for f in glob.glob(f'{ROOT}/scripts/danya-gold/fires-*.json'):
    for r in json.load(open(f)):
        if not r.get('status'): labelled.add(r['id'])
READ = {}
for p in glob.glob(f'{ROOT}/audit-reports/danya-grade-final-{rn}.*.jsonl'):
    for l in open(p):
        try: r = json.loads(l); READ[r['id']] = r
        except Exception: pass
out = []
for j in json.load(open(f'{ROOT}/audit-reports/danya-grade-jobs-{rn}.json')):
    if j.get('kind') not in LESSON or j['id'] in labelled: continue
    facts = []; seen = set()
    for a, b in j['pairs']:
        for f in READ.get(f'{a}|{b}', {}).get('facts', []):
            fams = sorted({fam(c) for c in f.get('claims', []) if c})
            if f['text'] in seen: continue
            seen.add(f['text'])
            facts.append({'move': b, 'computer': f['computer'], 'families': fams, 'text': f['text'][:260]})
    # keep every lesson/habit/clock fact, plus the 25 others sharing most words with the idea
    STOP = set('the a an and or of to in on is it its it\'s that this for with your their you they be as at by from not no but if so are was can has have will one more'.split())
    words = {w for w in __import__('re').findall(r"[a-z]+", j['idea'].lower()) if w not in STOP and len(w) > 2}
    lessonish = [f for f in facts if any(x.split(':')[0] in ('situation', 'habit') for x in f['families']) or f['computer'] in ('situationLesson', 'habitMoments')]
    rest = [f for f in facts if f not in lessonish]
    rest.sort(key=lambda f: -len(words & set(__import__('re').findall(r"[a-z]+", f['text'].lower()))))
    facts = lessonish + rest[:25]
    out.append({'id': j['id'], 'kind': j['kind'], 'idea': j['idea'], 'fen': j['fen'], 'facts': facts})
json.dump(out, open(f'{ROOT}/audit-reports/danya-label-input-{rn}.json', 'w'), indent=1, ensure_ascii=False)
print(rn, len(out), 'ideas to label;', sum(len(x['facts']) for x in out), 'facts')
