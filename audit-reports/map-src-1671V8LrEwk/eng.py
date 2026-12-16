import json,sys
from lib import *
Q=[
('b11 retreat?',11,''),('b11 Bb6 W',11,'Bb6'),('b13 Nxe4 vs Bxd2+',13,''),('b14 W',14,''),('b15 B',15,''),
('b17 O-O vs Nxd4',17,''),('b18 after O-O (W)',18,''),('b18 Nf3 Re8+',18,'Nf3 Re8+'),('b20 W',20,''),
('b21 B',21,''),('b21 Bc5 Nde4',21,'Bc5 Nde4'),('b21 Bc5 Nde4 Bb6 Nd5',21,'Bc5 Nde4 Bb6 Nd5'),('b23 B',23,''),
('b25 B',25,''),('b27 B',27,''),('b27 Bf5 Qf3',27,'Bf5 Qf3'),('b29 B',29,''),('b31 B',31,''),('b31 Qxc3 Rxb7',31,'Qxc3 Rxb7'),
('b33 B',33,''),('b33 d4',33,'d4'),('b33 d4 Qb5',33,'d4 Qb5'),('b35 B',35,''),('b35 Qxc3 Rec1',35,'Qxc3 Rec1'),
('b37 B',37,''),('b42 W',42,''),('b42 Ng5',42,'Ng5'),('b43 B',43,''),('b45 B',45,''),('b49 B',49,''),('b51 B',51,''),('b53 B',53,''),('b55 B',55,''),
('rev Qb3+ Kf8 Qxb4+ Qe7 W',14,'Bxb4 Nxb4 Bxf7+ Kxf7 Qb3+ Kf8 Qxb4+ Qe7'),('rev after Kxe7',14,'Bxb4 Nxb4 Bxf7+ Kxf7 Qb3+ Kf8 Qxb4+ Qe7 Qxe7+ Kxe7'),
('b5 B',5,''),('b8 W',8,''),
]
out=open(sys.argv[1],'a')
done={json.loads(l)['name'] for l in open(sys.argv[1])} if True else set()
for name,p,l in Q:
    if name in done: continue
    b=at(p,l.split())
    r=sf(b,18,3)
    out.write(json.dumps({'name':name,'ply':p,'line':l,'fen':b.fen(),'pv':r})+'\n'); out.flush()
    print(name,r[0][0],flush=True)
close()
