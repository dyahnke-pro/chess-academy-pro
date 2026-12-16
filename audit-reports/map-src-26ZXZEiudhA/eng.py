import json,sys
from lib import *
out=sys.argv[1]
try: done={json.loads(l)['name'] for l in open(out)}
except FileNotFoundError: done=set()
f=open(out,'a')
for p in range(0,61):
    name=f'b{p}'
    if name in done: continue
    b=at(p); r=sf(b,18,3)
    f.write(json.dumps({'name':name,'ply':p,'line':'','fen':b.fen(),'pv':r})+'\n'); f.flush()
close()
