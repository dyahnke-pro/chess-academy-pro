import json,chess,chess.engine
VID='PmStO-m1Eu4'
_C=json.load(open('/home/claude/wt-r1/data/danya-build-benchmark-r8/clocks.json'))[VID]
GS=[g['moves'] for g in _C]
SS=[[m['san'] for m in g[1:]] for g in GS]
G=GS[0]; SANS=SS[0]
def at(ply,line=(),gi=0):
    b=chess.Board()
    for s in SS[gi][:ply]: b.push_san(s)
    assert b.fen()==GS[gi][ply]['fen'],(gi,ply,b.fen())
    for s in line: b.push_san(s)
    return b
