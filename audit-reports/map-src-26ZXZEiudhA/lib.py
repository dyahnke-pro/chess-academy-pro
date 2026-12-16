import json,chess,chess.engine
VID='26ZXZEiudhA'
G=json.load(open('/home/claude/wt-map5/data/danya-build-benchmark-r1/clocks.json'))[VID][0]['moves']
SANS=[m['san'] for m in G[1:]]
def at(ply,line=()):
    b=chess.Board()
    for s in SANS[:ply]: b.push_san(s)
    assert b.fen()==G[ply]['fen'],(ply,b.fen(),G[ply]['fen'])
    for s in line: b.push_san(s)
    return b
_e=None
def sf(b,depth=18,multipv=3):
    global _e
    if _e is None: _e=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish'); _e.configure({'Hash':256,'Threads':1})
    inf=_e.analyse(b,chess.engine.Limit(depth=depth),multipv=multipv)
    return [(str(i['score'].white()), b.variation_san(i['pv'][:10])) for i in inf]
def close():
    global _e
    if _e: _e.quit(); _e=None
