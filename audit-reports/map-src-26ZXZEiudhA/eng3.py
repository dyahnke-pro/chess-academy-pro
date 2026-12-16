import json
from lib import *
Q=[(p,'') for p in (11,12,15,17,19,20,25,27,28,29,30,31,33,37,39,44,47,49,53,55,61,67,71)]+[(20,'Nd3'),(20,'Nd3 g5'),(20,'Nd3 Qd6'),(20,'Nd3 Qd6 Bf4 Rxf4 Nxf4 Qxf4'),(31,'Nxe5 Qxf4 Nd3+'),(39,'a4'),(44,'b3'),(15,'d5 Neg5 Rf8 Qe2'),(10,'Bd3'),(10,'Bd3 Nxe4 Nxe4 d5'),(30,'g4'),(19,'b6'),(29,'a5'),(47,'Rb4+ Nb3')]
done={json.loads(l)['name'] for l in open('eng1.jsonl')}
out=open('eng1.jsonl','a')
for p,l in Q:
    name=f'g2 b{p} {l}'.strip()
    if name in done: continue
    b=at(p,l.split(),1); r=sf(b,18,3)
    out.write(json.dumps({'name':name,'game':1,'ply':p,'line':l,'fen':b.fen(),'pv':r})+'\n'); out.flush()
    print(name,'|',' || '.join(f'{a} {c[:46]}' for a,c in r),flush=True)
close()
