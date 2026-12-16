import json,chess,chess.engine
VID='26ZXZEiudhA'
_C=json.load(open('/home/claude/wt-r1/data/danya-build-benchmark-r1/clocks.json'))[VID]
GS=[g['moves'] for g in _C]
SS=[[m['san'] for m in g[1:]] for g in GS]
G=GS[0]; SANS=SS[0]
def at(ply,line=(),gi=0):
    b=chess.Board()
    for s in SS[gi][:ply]: b.push_san(s)
    assert b.fen()==GS[gi][ply]['fen'],(gi,ply,b.fen())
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
