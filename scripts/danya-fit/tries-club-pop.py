import json,urllib.parse,urllib.request,time,os,sys
rows=json.load(open('/home/claude/fit/try-rows2.json'))
fens={}
import glob
R='/home/claude/wt-r1/'
# need full fens: rebuild from keys (key is first 4 fields) 
keys=sorted(set(r['k'] for r in rows if r['hasTry']))
out='/home/claude/fit/pop.jsonl'; done=set(json.loads(l)['k'] for l in open(out)) if os.path.exists(out) else set()
f=open(out,'a'); n=0
for k in keys:
    if k in done: continue
    fen=k+' 0 1'
    u='https://chess-academy-pro.vercel.app/api/lichess-explorer?source=lichess&ratings=1400,1600,1800&speeds=blitz,rapid&moves=12&fen='+urllib.parse.quote(fen)
    try:
        j=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'danya-fit'}),timeout=20))
        tot=j['white']+j['draws']+j['black']
        f.write(json.dumps({'k':k,'tot':tot,'moves':{m['uci']:m['white']+m['draws']+m['black'] for m in j['moves']}})+'\n'); f.flush(); n+=1
    except Exception as e:
        print('err',str(e)[:80],flush=True); time.sleep(3)
    time.sleep(0.35)
    if n%50==0: print(n,flush=True)
print('done',n)
