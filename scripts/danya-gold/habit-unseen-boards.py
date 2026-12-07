# The unseen-video boards for the habit generality measure (habitMoments.unseen.measure.test.ts):
# 30 bank videos outside the gold, every game ply whose two boards have bank engine reads.
#   python3 scripts/danya-gold/habit-unseen-boards.py  (writes /tmp/h4/unseen.json)
import json,glob,sys,random,chess
sys.path.insert(0,'/tmp/hab2'); import games
GOLD={'6si_sctYAS0','1671V8LrEwk','26ZXZEiudhA','2Mys0GRUgM4','475QvJRimkI','lLkqjBOGgek','Y-a6cV08zDM','KNwKz9Ssi8c'}
k4=lambda f:' '.join(f.split()[:4])
R={}
for fn in glob.glob('/tmp/bankreads/reads*.jsonl'):
  for l in open(fn):
    try: d=json.loads(l)
    except: continue
    R[k4(d['fen'])]=[{'evaluation':None if x['mate'] is not None else x['cp'],'mate':x['mate'],'moves':x['uci']} for x in d['lines']]
vids=sorted(f.split('/')[-1][:-5] for f in glob.glob('/tmp/bank/*.json'))
vids=[v for v in vids if v not in GOLD]
random.seed(7); random.shuffle(vids)
out=[];used=[]
for v in vids:
  if len(used)>=30: break
  try: gs=games.games(v)
  except Exception: continue
  if not gs: continue
  g=max(gs,key=len)
  if len(g)<20: continue
  b=chess.Board(); n=0; rows=[]
  for i,s in enumerate(g):
    fb=b.fen()
    try: b.push_san(s)
    except Exception: break
    if k4(fb) in R and k4(b.fen()) in R and R[k4(fb)] and R[k4(b.fen())]:
      rows.append({'v':v,'ply':i,'fenBefore':fb,'san':s,'history':g[:i],'before':R[k4(fb)],'after':R[k4(b.fen())]})
  if len(rows)>=15: out+=rows; used.append(v)
json.dump(out,open('/tmp/h4/unseen.json','w'))
print(len(used),len(out),used)
