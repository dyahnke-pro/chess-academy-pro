"""Play vs review score for one mirrored video (David 2026-12-16).
usage: V=<video> python3 scripts/danya-gold/section-score.py <key-on walk.jsonl ...>
Per section (map `section`): counted ideas, computed (whole+corrected), and, with the
key on, how many keyed ideas Review (`said`) and Learn (`saidLive`) actually speak;
plus each surface's extras (said sentences that are no keyed sentence)."""
import json, os, re, sys, collections
sys.path.insert(0, os.path.dirname(__file__))
SAN=r'…?(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?'
# the price a surface reads at its own depth is one token (key-measure.py and mirrorKey.ts read it the same)
PRICE=r'\bthe engine rates (\S+) (?:(?:about|close to|nearly|roughly|far|much|more than|a little|slightly) )?(?:(?:a|half a|one|two|three|four|five|six|seven|eight|nine|ten|\d+(?:\.\d+)?) (?:pawns?|points?)(?: and a half)? )?(worse|lower|better)\b'
def one(s):
  s=re.sub(r', and (?:the game stays|you stay|they stay) [^.]*\.$','.',s)
  s=re.sub(PRICE,r'the engine rates \1 ~ \2',s)
  a=re.match(r'^(You|They) (?:play|played|go|went|went for|chose|choose) ('+SAN+r')(?: —|,|:)? (?:which|it) ',s)
  if a: return f"{a[1]}|{a[2]}|"+s[a.end():]
  b=re.match(r'^(Your|Their) ('+SAN+r') ',s)
  if b: return ('You' if b[1]=='Your' else 'They')+f"|{b[2]}|"+s[b.end():]
  return s
def sents(t): return [one(x) for x in re.split(r'(?<=[.!?])\s+',re.sub(r'\s+',' ',t).strip()) if x]
from mirror_boards import boards_of, record_board, on_board
V=os.environ['V'].lstrip('-')
# THE KEY HAS A BOARD (builder 27): a keyed sentence counts for an idea only on a board he said it on.
BOARDS=boards_of(os.environ['V'])
K=json.load(open(f'audit-reports/mirror/mirror--{V}.json'))['ideas']
M=json.load(open(f'audit-reports/mirror/map--{V}.json')); R=M.get('records') or M.get('ideas')
sec={str(r['id']):r.get('section','play') for r in R}
W=[json.loads(l) for f in sys.argv[1:] for l in open(f)]
key=collections.defaultdict(list)  # sentence -> every idea id it carries (one sentence can carry two of his ideas)
for k,v in K.items():
  if v['verdict'] in ('whole','corrected','no-why') and (v.get('coach') or {}).get('text'):
    for s in [x for tx in [v['coach']['text'],*v['coach'].get('alts',[])] for x in sents(tx)]:
      if k not in key[s]: key[s].append(k)
spoken={'review':set(),'learn':set()}; extras={'review':0,'learn':0}; total={'review':0,'learn':0}
elsewhere={'review':0,'learn':0}
for r in W:
  here=record_board(r)
  for surf,field in (('review','said'),('learn','saidLive')):
    for x in r.get(field,[]):
      for s in sents(x['text']):
        total[surf]+=1
        ids=[k for k in key.get(s,[]) if on_board(BOARDS.get(k),here)]
        if ids: spoken[surf].update(ids)
        else:
          extras[surf]+=1
          if s in key: elsewhere[surf]+=1
out=collections.defaultdict(lambda: collections.Counter())
for k,v in K.items():
  sct=sec.get(k,'play')
  if v['verdict']=='set-aside': continue
  out[sct]['counted']+=1
  if v['verdict'] in ('whole','corrected'): out[sct]['computed']+=1
  for surf in ('review','learn'):
    if k in spoken[surf]: out[sct][surf+'Said']+=1
for sct in ('play','review'):
  c=out[sct]; n=c['counted'] or 1
  print(f"{V} {sct:6} counted {c['counted']:3}  computed {c['computed']:3} ({100*c['computed']/n:.0f}%)  Review says {c['reviewSaid']:3} ({100*c['reviewSaid']/n:.0f}%)  Learn says {c['learnSaid']:3} ({100*c['learnSaid']/n:.0f}%)")
print(f"{V} extras (sentences said that are no keyed idea on their board): Review {extras['review']} of {total['review']} (keyed elsewhere {elsewhere['review']}), Learn {extras['learn']} of {total['learn']} (keyed elsewhere {elsewhere['learn']})")
