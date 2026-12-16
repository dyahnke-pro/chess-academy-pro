import json,sys,re
sys.path.insert(0,'/home/claude/mapcheck2')
import build
RECS=build.RECS
for f in sorted(__import__('glob').glob('/home/claude/mapcheck2/recs_*.py')): exec(open(f).read(),{'r':build.r,'PIN':build.PIN})
M={r['id']:r for r in json.load(open('/home/claude/mapcheck2/map.json'))['records']}
ents=json.load(open('/home/claude/mapcheck2/ents.json'))
lo,hi=float(sys.argv[1]),float(sys.argv[2])
items=[]
for t,i,p,c,s in ents:
    if lo<=t<hi: items.append((t,0,f'  [{c} i={i} t={t} bank={p}] {s}'))
for k,R in RECS.items():
    m=M[k]
    if lo<=m['t']<hi:
        st={'m':'M','sa':'SA'}.get(R['st'][:2].rstrip(':'),R['st'][:2])
        st='M' if R['st']=='m' else R['st'][:40]
        items.append((m['t'],1,f">>#{k} t={m['t']} {st} B={R['B']} why={R['why']} f={R['facts']} :: {R['gist']}"+(f" [inf {R['inf']}]" if R['inf'] else '')+(f" [flag]" if R['flag'] else '')))
for x in sorted(items): print(x[2])
