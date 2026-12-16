import json,sys
from lib import *
N='cxd4 Bd3 Nc6 O-O'
Q=[
('a6 try @15',15,'a6'),('board15 after a4',15,''),('board14 before a4',14,''),('board13 Qb6 alts',13,''),
('board11 after Be2',11,''),('board10 Be2?',10,''),('board12 (b5 played)',12,''),('board11 b5 alts',11,''),
('Bd7 a4 a6',13,'Bd7 a4 a6'),('Bb7 a4 a6',13,'Bb7 a4 a6'),('a4 b4 b3 c3',12,'a4 b4 b3 c3'),('a4 b4 c3 b3',12,'a4 b4 c3 b3'),
('board22 castle?',22,''),('board23 after OO',23,''),('Rd8 c3',23,'Rd8 c3'),
('board24 f6',24,''),('board26',26,''),('Qe2 Nxd4 line',26,'Qe2 Nxd4 Nxd4 Qxd4 Qxe6+ Be7'),('Qc6+ Kf7',26,'Qe2 Nxd4 Nxd4 Qxd4 Qxe6+ Be7 Qc6+ Kf7'),
('after Re1 Qd7 Qxc4',26,'Qe2 Nxd4 Nxd4 Qxd4 Qxe6+ Be7 Re1 Qd7 Qxc4'),('board27',27,''),('board28',28,''),('board29',29,''),
('Kg8 Nxe6',29,'Kg8 Nxe6'),('board30',30,''),('Nxe6 Kf7',30,'Nxe6 Kf7'),('board32',32,''),('board34',34,''),('board35',35,''),
('Nd8 c3 Be7',27,'Nd8 c3 Be7'),('L124 Na5 Ba3',23,'Be7 Nfd2 Rd8 Qe2 Qb5 c3 Nf6 Ne4 Nd5 Nbd2 Na5 Ba3'),('L123 Nd5',23,'Nge7 c3 Rd8 Qe2 Qb5 Nbd2 Nd5'),
('L137 Qb5?',23,'Nge7 Nbd2 Rd8 c3 Qb5'),
('nimzo after cxd4',7,'cxd4'),('Nxd4 Nc6',7,'cxd4 Nxd4 Nc6'),('Qxd4 Nc6',7,'cxd4 Qxd4 Nc6'),('Bd3 Nc6 OO',7,N),
('greek gift castle',7,N+' Bc5 Nbd2 Nge7 Nb3 Bb6 Re1 O-O'),('greek Qg4',7,N+' Bc5 Nbd2 Nge7 Nb3 Bb6 Re1 O-O Bxh7+ Kxh7 Ng5+ Kg6 Qg4'),
('Ng6 line',7,N+' Bc5 Nbd2 Nge7 Nb3 Bb6 Re1 Ng6'),('h3',7,N+' Bc5 Nbd2 Nge7 Nb3 Bb6 Re1 Ng6 Bxg6 hxg6 h3'),('hxg6 before h3',7,N+' Bc5 Nbd2 Nge7 Nb3 Bb6 Re1 Ng6 Bxg6 hxg6'),
('f6 Bb5',7,N+' f6 Bb5'),('f6 (W to move)',7,N+' f6'),('board8 Bb5?',8,''),
('g4 Nh4',13,'Bd7 c3 Nge7 O-O Nf5 g4 Nh4'),('h5 board',13,'Bd7 g4 Nge7 h4 Nf5 h5'),('board13 h4?',13,'Bd7'),
]
out=open(sys.argv[1],'w')
for name,p,l in Q:
    b=at(p,l.split())
    r=sf(b,18,3)
    out.write(json.dumps({'name':name,'ply':p,'line':l,'fen':b.fen(),'pv':r})+'\n'); out.flush()
close()
