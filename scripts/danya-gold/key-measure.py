import json,re,sys,collections
SAN=r'…?(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?'
PRICE=r'\bthe engine rates (\S+) (?:(?:about|close to|nearly|roughly|far|much|more than|a little|slightly) )?(?:(?:a|half a|one|two|three|four|five|six|seven|eight|nine|ten|\d+(?:\.\d+)?) (?:pawns?|points?)(?: and a half)? )?(worse|lower|better)\b'
def one(s):
  s=re.sub(r', and (?:the game stays|you stay|they stay) [^.]*\.$','.',s)
  s=re.sub(PRICE,r'the engine rates \1 ~ \2',s)
  a=re.match(r'^(You|They) (?:play|played|go|went|went for|chose|choose) ('+SAN+r')(?: —|,|:)? (?:which|it) ',s)
  if a: return f"{a[1]}|{a[2]}|"+s[a.end():]
  b=re.match(r'^(Your|Their) ('+SAN+r') ',s)
  if b: return ('You' if b[1]=='Your' else 'They')+f"|{b[2]}|"+s[b.end():]
  return s
def norm(t): return ' '.join(one(x) for x in re.split(r'(?<=[.!?])\s+',re.sub(r'\s+',' ',t).strip()))
import os
sys.path.insert(0,os.path.dirname(__file__))
from mirror_boards import boards_of, record_board, on_board
VID=os.environ.get('V','FRuDd_oXz4')
# THE KEY HAS A BOARD (builder 27): a keyed sentence counts as his only on a board he said it on; the same
# sentence spoken on any other board is an EXTRA.
BOARDS=boards_of(VID)
K=json.load(open('audit-reports/mirror/mirror--'+os.environ.get('V','FRuDd_oXz4').lstrip('-')+'.json'))['ideas']
# one sentence can carry two of his ideas (the judged key maps both to it): a said sentence counts for every id it carries
keyed={}; ids_of=collections.defaultdict(list)
for k,v in K.items():
  if v['verdict'] in ('whole','corrected','no-why') and (v.get('coach') or {}).get('text'):
    for tx in [v['coach']['text'],*v['coach'].get('alts',[])]:
      nt=norm(tx); keyed.setdefault(nt,k); ids_of[nt].append(k)
W=[json.loads(l) for f in sys.argv[1:] for l in open(f)]
said=extra=his=0; extras=[]; reworded=[]; seen=set(); elsewhere=0
for r in W:
  here=record_board(r)
  ids_here=lambda kt: [k for k in ids_of[kt] if on_board(BOARDS.get(k),here)]
  kh={kt:kid for kt,kid in keyed.items() if ids_here(kt)}  # the keyed sentences of THIS board
  for x in r.get(os.environ.get('FIELD','said')) or []:
    said+=1
    t=norm(x['text'])
    # every keyed sentence inside a said keyed text is said with it (#52 carries #151 whole)
    sub=lambda: [seen.update(ids_here(kt)) for kt in kh if kt in t]
    if t in kh: his+=1; seen.update(ids_here(t)); sub(); continue
    if x['computer']=='moveThoughtFacts': continue  # the thought passage = its kept sentences, recorded above them
    rest=t; hit=[]
    for kt,kid in sorted(kh.items(),key=lambda a:-len(a[0])):
      if kt in rest: rest=rest.replace(kt,' '); hit.extend(ids_here(kt))
    if hit and not re.sub(r'[\s,.;—-]|and it needs an answer this move','',rest): his+=1; seen.update(hit); sub()
    else:
      tw=set(re.findall(r"[\w…+#]+",t.lower()))
      best=None
      for kt,kid in kh.items():
        kw=set(re.findall(r"[\w…+#]+",kt.lower()))
        if tw and len(tw&kw)/len(tw)>=0.8: best=kt; break
      if best: his+=1; seen.update(ids_here(best)); reworded.append((r.get('ply'),keyed[best]))
      else:
        extra+=1; extras.append((r.get('ply'),x['computer'],x['text'][:120]))
        if t in keyed or any(kt in t for kt in keyed if kt): elsewhere+=1
import re as _re
plyOf=lambda k: int(_re.match(r'ply (\d+)',str(K[k]['coach']['where'])).group(1))
game_ids=[k for k,v in K.items() if v['verdict'] in ('whole','corrected','no-why') and _re.match(r'ply \d+',str((v.get('coach') or {}).get('where','')))]
plies={r['ply'] for r in W if 'ply' in r}
gm=[k for k in game_ids if plyOf(k) in plies]
miss=[k for k in gm if k not in seen]
print(f'plies {len(plies)}; said {said}; his {his}; extra {extra} (of them a keyed sentence off its board: {elsewhere}); game-board keyed ideas in range {len(gm)}, said {len(gm)-len(miss)}; missing {miss}')
print('reworded (his idea, other wording):',reworded)
for e in extras[:15]: print('EXTRA',e)
