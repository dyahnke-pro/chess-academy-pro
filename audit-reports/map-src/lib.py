import json,chess,chess.engine
R='/home/claude/wt-b4/'
G=json.load(open(R+'data/danya-build-benchmark-r3/clocks.json'))['-FRuDd_oXz4'][0]['moves']
SANS=[m['san'] for m in G[1:]]
def at(ply,line=()):
    b=chess.Board()
    for s in SANS[:ply]: b.push_san(s)
    assert b.fen()==G[ply]['fen'],(ply,b.fen(),G[ply]['fen'])
    for s in line: b.push_san(s)
    return b
START={}
def frm(fen,line=()):
    b=chess.Board(fen)
    for s in line: b.push_san(s)
    return b
_e=None
def sf(b,depth=18,multipv=3):
    global _e
    if _e is None: _e=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish'); _e.configure({'Hash':256,'Threads':2})
    inf=_e.analyse(b,chess.engine.Limit(depth=depth),multipv=multipv)
    out=[]
    for i in inf:
        sc=i['score'].white()
        out.append((str(sc), b.variation_san(i['pv'][:10])))
    return out
def close():
    global _e
    if _e: _e.quit(); _e=None
