import json
from lib import *
Q=[('b10 h3',10,'h3'),('b10 d5',10,'d5'),('b12 Bc4',12,'Bc4'),('b16 Be3',16,'Be3'),('b18 a4',18,'a4'),('b22 Bb3 Na5',22,'Bb3 Na5'),('b22 Bb3 Na5 Ba2 Qxb2',22,'Bb3 Na5 Ba2 Qxb2'),('b24 Bxe7',24,'Bxe7'),('b32 Nc5',32,'Nc5'),('b34 Nd3',34,'Nd3'),('b34 Nxa6 Bc8',34,'Nxa6 Bc8'),('b34 Nxa6 Rdc8',34,'Nxa6 Rdc8'),('b36 Nfe5 b5',36,'Nfe5 b5'),('b42 Re4',42,'Re4'),('b43 f5',43,'f5'),('b43 c5',43,'c5'),('b43 c6',43,'c6'),('b43 Bf7',43,'Bf7'),('b51 Nd5 Bc4',51,'Nd5 Bc4'),('b48 Rxd1',48,'Rxd1')]
done={json.loads(l)['name'] for l in open('eng1.jsonl')}
out=open('eng1.jsonl','a')
for name,p,l in Q:
    if name in done: continue
    b=at(p,l.split()); r=sf(b,18,3)
    out.write(json.dumps({'name':name,'ply':p,'line':l,'fen':b.fen(),'pv':r})+'\n'); out.flush()
    print(name,'|',' || '.join(f'{a} {c[:50]}' for a,c in r),flush=True)
close()
