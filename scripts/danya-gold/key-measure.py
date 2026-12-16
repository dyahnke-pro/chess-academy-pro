import json,re,sys,collections
SAN=r'…?(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?'
def one(s):
  s=re.sub(r', and (?:the game stays|you stay|they stay) [^.]*\.$','.',s)
  a=re.match(r'^(You|They) (?:play|played|go|went|went for|chose|choose) ('+SAN+r')(?: —|,|:)? (?:which|it) ',s)
  if a: return f"{a[1]}|{a[2]}|"+s[a.end():]
  b=re.match(r'^(Your|Their) ('+SAN+r') ',s)
  if b: return ('You' if b[1]=='Your' else 'They')+f"|{b[2]}|"+s[b.end():]
  return s
def norm(t): return ' '.join(one(x) for x in re.split(r'(?<=[.!?])\s+',re.sub(r'\s+',' ',t).strip()))
import os
K=json.load(open('audit-reports/mirror/mirror--'+os.environ.get('V','FRuDd_oXz4').lstrip('-')+'.json'))['ideas']
keyed={norm(v['coach']['text']):k for k,v in K.items() if v['verdict'] in ('whole','corrected','no-why') and (v.get('coach') or {}).get('text')}
W=[json.loads(l) for f in sys.argv[1:] for l in open(f)]
said=extra=his=0; extras=[]; reworded=[]; seen=set()
for r in W:
  for x in r['said']:
    said+=1
    t=norm(x['text'])
    if t in keyed: his+=1; seen.add(keyed[t]); continue
    if x['computer']=='moveThoughtFacts': continue  # the thought passage = its kept sentences, recorded above them
    rest=t; hit=[]
    for kt,kid in sorted(keyed.items(),key=lambda a:-len(a[0])):
      if kt in rest: rest=rest.replace(kt,' '); hit.append(kid)
    if hit and not re.sub(r'[\s,.;—-]|and it needs an answer this move','',rest): his+=1; seen.update(hit)
    else:
      tw=set(re.findall(r"[\w…+#]+",t.lower()))
      best=None
      for kt,kid in keyed.items():
        kw=set(re.findall(r"[\w…+#]+",kt.lower()))
        if tw and len(tw&kw)/len(tw)>=0.8: best=kid; break
      if best: his+=1; seen.add(best); reworded.append((r['ply'],best))
      else: extra+=1; extras.append((r['ply'],x['computer'],x['text'][:120]))
game_ids=[k for k,v in K.items() if v['verdict'] in ('whole','corrected','no-why') and str((v.get('coach') or {}).get('where','')).startswith('ply ')]
plies={r['ply'] for r in W}
gm=[k for k in game_ids if int(K[k]['coach']['where'].split()[1]) in plies]
miss=[k for k in gm if k not in seen]
print(f'plies {len(plies)}; said {said}; his {his}; extra {extra}; game-board keyed ideas in range {len(gm)}, said {len(gm)-len(miss)}; missing {miss}')
print('reworded (his idea, other wording):',reworded)
for e in extras[:15]: print('EXTRA',e)
