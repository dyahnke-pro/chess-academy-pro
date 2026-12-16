import json
from lib import *
Q=[('b15 Nxc3',15,'Nxc3'),('b53 h5',53,'h5'),('b55 d4',55,'d4'),('b55 Nb3',55,'Nb3'),('b27 Bf5',27,'Bf5'),('b21 Bc5',21,'Bc5'),('b23 d5',23,'d5'),('b43 h6',43,'h6')]
out=open('eng1.jsonl','a')
for name,p,l in Q:
    b=at(p,l.split()); r=sf(b,18,3)
    out.write(json.dumps({'name':name,'ply':p,'line':l,'fen':b.fen(),'pv':r})+'\n'); out.flush()
    print(name,'|',' || '.join(f'{a} {c[:50]}' for a,c in r),flush=True)
close()
