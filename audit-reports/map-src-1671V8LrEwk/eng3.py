import json,chess
from lib import at,sf,close
out=open('eng1.jsonl','a')
def wf(ply,changes):
    b=at(ply)
    for frm,to in changes:
        p=b.remove_piece_at(chess.parse_square(frm)); b.set_piece_at(chess.parse_square(to),p)
    b.clear_stack(); return b
W46=wf(32,[('g8','e8')]); W96=wf(37,[('c6','c7')])
for name,b,mv in [('W46 king e8',W46,None),('W46 Bb5',W46,'Bb5'),('W96 pawn c7',W96,None),('W96 Bf5',W96,'Bf5'),('W96 Bf5 Qxd5',W96,'Bf5 Qxd5')]:
    print(name,b.fen(),b.is_valid())
    c=b.copy()
    for s in (mv or '').split(): c.push_san(s)
    r=sf(c,18,3); out.write(json.dumps({'name':name,'fen':c.fen(),'pv':r})+'\n'); out.flush()
    print('  ',' || '.join(f'{a} {x[:55]}' for a,x in r))
close()
