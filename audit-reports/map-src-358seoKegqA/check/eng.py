import sys,json,chess,chess.engine
sys.path.insert(0,'/home/claude/mapcheck2')
from lib import at
E=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish'); E.configure({'Hash':256,'Threads':1})
def ev(b,d=18,mp=3):
    inf=E.analyse(b,chess.engine.Limit(depth=d),multipv=mp)
    return [(i['score'].white().score(mate_score=10000)/100, b.variation_san(i['pv'][:6])) for i in inf]
def mv(b,m,d=18):
    b2=b.copy(); b2.push_san(m); i=E.analyse(b2,chess.engine.Limit(depth=d)); return i['score'].white().score(mate_score=10000)/100
jobs=[ # (id, ply, line, moves to price)
(54,15,[],['fxe6','Bxe6']),(46,14,[],['dxe6','Nc3']),(97,30,['Nh4'],['Nf4']),(100,30,['Nh4','Nf4'],['gxf4']),
(126,40,['Rxe6','Qxe6'],['Bd5']),(128,40,[],['Nd5','Ne4']),(130,40,[],['Ne4']),(157,53,[],['Qf6']),(163,55,[],['e5']),
(196,74,[],['Rf4']),(210,83,[],['a5']),(219,91,[],['Rc2']),(246,124,[],['Rc1','b7']),(248,124,['Ra4'],['Kc6']),
(199,76,['a4'],['Ra2+']),(202,76,['Rxe4'],['Qc6']),(29,9,[],['c5']),(181,64,[],['Rf5']),(187,66,[],['Qf4']),(236,112,[],['Kb8']),
(316,50,[],['Kg1','Kh1','Kf3','Rxe3']),(119,35,['Nd4','Nxd4','cxd4'],[]),(219.1,92,[],[]),(225,98,[],['b4']),(206,79,['Qd6'],[]),(208,82,[],['c5']),
]
for jid,ply,line,ms in jobs:
    b=at(ply,line)
    out={'id':jid,'ply':ply,'line':line,'best':ev(b)}
    out['priced']={m:mv(b,m) for m in ms}
    print(json.dumps(out),flush=True)
E.quit()
