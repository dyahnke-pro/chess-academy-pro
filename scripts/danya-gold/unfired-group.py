import json,collections,sys
rows={}
for f in (sys.argv[1:] or ['audit-reports/unfired-check-v1.jsonl','audit-reports/unfired-check.jsonl']):
  try:
    for l in open(f):
      j=json.loads(l); rows[(j['id'],j['computer'],j['claim'])]=j
  except FileNotFoundError: pass
def cause(j):
  if 'fired' not in j: return 'status-row'
  if j['reviewSaid'] or j['liveSaid']:
    return 'said' if j['fired'] else 'said-by-another-computer'
  if not j['fired']: return 'does-not-fire'
  h=' '.join(j['heldReason'])
  if 'review:' in h or ('review' not in h and 'live' not in h and h):
    if 'already-said' in h: return 'fires-held-review-already-said'
    if 'not-his-idea' in h and 'live' not in h: return 'fires-held-review-not-his-idea'
  if 'reviewAll' in j and not any(j['computer']==x.split(' | ')[0] for x in j['reviewAll']) and not any(j['computer']==x.split(' | ')[1] for x in j.get('reviewHeld',[])):
    return 'fires-computer-absent-from-review-walk'
  return 'fires-review-other-wording(stale-claim?)' if 'reviewAll' in j else 'fires-not-in-review(v1, no dump)'
c=collections.defaultdict(list)
for j in rows.values(): c[cause(j)].append(f"{j['id']} {j['computer']}")
out={k:v for k,v in sorted(c.items(),key=lambda x:-len(x[1]))}
json.dump(out,open('audit-reports/unfired-causes-after.json' if sys.argv[1:] else 'audit-reports/unfired-causes.json','w'),indent=1)
print(len(rows)); [print(len(v),k) for k,v in out.items()]
