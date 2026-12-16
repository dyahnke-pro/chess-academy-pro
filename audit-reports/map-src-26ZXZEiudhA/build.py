import json,re,glob,sys,chess
sys.path.insert(0,'/home/claude/mapwork5')
from lib import G,SANS,at,GS,SS
VID='26ZXZEiudhA'
LIVE_END=535.0
gold=json.load(open('/home/claude/wt-map5/data/danya-gold-transcript/26ZXZEiudhA.json'))['ideas']
NEW={}   # id -> t for records the gold lacks
def key(fen): return ' '.join(fen.split(' ')[:2])
# screen reads: (t, key, source)
SCR=[]
for x in json.load(open('/home/claude/haiku/bank-full/26ZXZEiudhA.json'))['moves']:
    if x.get('gameId') or x.get('boardSource')=='recovered': continue   # recovered from the game record, not a frame read
    SCR.append((x['t'],key(x['fen']),f"source timeline entry at {x['t']}s"))
for i,x in enumerate(gold):
    if x.get('screenFen'): SCR.append((x['t'],key(x['screenFen']),f"frame read for gold idea {i} at {x['t']}s"))
    elif x.get('screenCheck')=='match' and x.get('fen'): SCR.append((x['t'],key(x['fen']),f"frame check 'match' for gold idea {i} at {x['t']}s"))
    elif x.get('screenCheck')=='set from screen' and x.get('fen'): SCR.append((x['t'],key(x['fen']),f"frame read ('set from screen') for gold idea {i} at {x['t']}s"))
SCR.sort()
RECS={}
_ns={}; exec(open('/home/claude/mapwork5/engnotes.py').read(),_ns); ENG=_ns['E']; FLG=_ns['F']
def r(id,B,gist,whose,st='m',cont=None,facts='',note='',inf=None,hl=None,why=True,flag=None,t=None):
    assert id not in RECS,id
    if t is not None: NEW[id]=t
    RECS[id]=dict(id=id,B=B,gist=gist,whose=whose,st=st,cont=cont,facts=facts,note=note,inf=inf,hl=hl,why=why,flag=flag)
PIECE={'P':chess.PAWN,'N':chess.KNIGHT,'B':chess.BISHOP,'R':chess.ROOK,'Q':chess.QUEEN,'K':chess.KING}
names={'P':'pawn','N':'knight','B':'bishop','R':'rook','Q':'queen','K':'king'}
def chk_fact(tok,pre,post,pt,errs,proved):
    def pc(b,t):
        col=chess.WHITE if t[0]=='w' else chess.BLACK; p=b.piece_at(chess.parse_square(t[2:4]))
        return p is not None and p.color==col and p.piece_type==PIECE[t[1]]
    ok=False
    try:
        if re.fullmatch(r'[wb][PNBRQK][a-h][1-8]',tok):
            ok=pc(pre,tok); proved.append(f"{'White' if tok[0]=='w' else 'Black'} {names[tok[1]]} on {tok[2:]}")
        elif re.fullmatch(r'p[wb][PNBRQK][a-h][1-8]',tok):
            ok=pc(post,tok[1:]); proved.append(f"after the move: {'White' if tok[1]=='w' else 'Black'} {names[tok[2]]} on {tok[3:]}")
        elif tok.startswith('-'):
            ok=pre.piece_at(chess.parse_square(tok[1:])) is None; proved.append(f"{tok[1:]} is empty")
        elif tok.startswith('N:'):
            b=pt.copy(); b.push(chess.Move.null()); san=tok[2:]
            mv=b.parse_san(san.rstrip('#+')); b.push(mv); ok=True
            if san.endswith('#'): ok=b.is_checkmate()
            elif san.endswith('+'): ok=b.is_check()
            proved.append(f"if it were the other side's move, {san} is legal"+(' and is mate' if san.endswith('#') else ' and is check' if san.endswith('+') else ''))
        elif tok.startswith('V:') or tok.startswith('U:'):
            b=(pt if tok[0]=='V' else pre).copy(); seq=tok[2:].split(',')
            for s in seq:
                mv=b.parse_san(s.rstrip('#+')); b.push(mv)
                if s.endswith('#') and not b.is_checkmate(): raise ValueError('not mate '+s)
                if s.endswith('+') and not b.is_check(): raise ValueError('not check '+s)
            ok=True; proved.append(('from the board after the line: ' if tok[0]=='V' else 'from the idea board: ')+' '.join(seq)+' is legal'+(' and ends in mate' if seq[-1].endswith('#') else ''))
        elif tok.startswith('X:'):
            _,c,sq,n=tok.split(':'); col=chess.WHITE if c=='w' else chess.BLACK
            k=len(pt.attackers(col,chess.parse_square(sq))); ok=k>=int(n); proved.append(f"{'White' if c=='w' else 'Black'} attacks {sq} {k} time(s) on the board after the line")
        elif tok.startswith('Z:'):   # Z:w:e6:0 exactly n attackers
            _,c,sq,n=tok.split(':'); col=chess.WHITE if c=='w' else chess.BLACK
            k=len(pt.attackers(col,chess.parse_square(sq))); ok=k==int(n); proved.append(f"{'White' if c=='w' else 'Black'} attacks {sq} exactly {k} time(s) on the board after the line")
    except Exception as e: errs.append(f'{tok}: {e!r}'); return
    if not ok: errs.append('fact failed: '+tok)
def tof(id): return NEW[id] if id in NEW else gold[id]['t']
def build(rec):
    id=rec['id']; t=tof(id); g=gold[id] if id<len(gold) else {}
    out={'id':id,'t':t,'link':f"https://youtu.be/{VID}?t={int(t)}",'gist':rec['gist'],'kind':g.get('kind','added')}
    if id in NEW: out['tEstimated']=True; out['added']='by the mapper (idea in the transcript the gold list lacks)'
    errs=[]; proved=[]; B=rec['B']; general=False; st=rec['st']; gi=0
    if B and B.startswith('2/'): gi=1; B=B[2:]
    G=GS[gi]; SANS=SS[gi]
    pre=post=None; seen=[]
    if B is None:
        board={'kind':'none','fen':None}
    else:
        whatif=None
        if B.startswith('G:'): general=True; B=B[2:]
        if B.startswith('W:'):
            B=B[2:]; parts=(B.split('|')+['','','',''])[:4]
            ply=int(parts[0]); whatif=parts[1].split(); line=[]; move=parts[2].strip(); then=parts[3].split()
            pre=at(ply,(),gi)
            for ch in whatif:
                a,b_=ch.split('-'); p=pre.remove_piece_at(chess.parse_square(a))
                if p is None or pre.piece_at(chess.parse_square(b_)) is not None: errs.append('whatif change impossible: '+ch)
                pre.set_piece_at(chess.parse_square(b_),p)
            pre.castling_rights=chess.BB_EMPTY; pre.clear_stack()
            if not pre.is_valid(): errs.append('whatif board not a legal position')
        else:
          parts=(B.split('|')+['','','',''])[:4]
          ply=int(parts[0]); line=parts[1].split(); move=parts[2].strip(); then=parts[3].split()
          try: pre=at(ply,line,gi)
          except Exception as e: errs.append(f'line illegal: {e!r}'); pre=at(ply,(),gi)
        post=pre.copy(); isgame=False
        if move:
            try:
                mv=pre.parse_san(move.rstrip('+#')); post.push(mv)
                if move.endswith('#') and not post.is_checkmate(): errs.append('move not mate')
                if move.endswith('+') and not post.is_check(): errs.append('move not check')
                if not move.endswith(('+','#')) and post.is_check(): errs.append('move gives check but SAN has no +')
                isgame=(not line) and not whatif and ply<len(SANS) and SANS[ply].rstrip('+#')==move.rstrip('+#')
                proved.append(f"{move} is legal on the board"+(f" and is the game move (ply {ply+1})" if isgame else ''))
            except Exception as e: errs.append(f'move illegal: {move} {e!r}')
        b2=post.copy(); seq=[key(pre.fen()),key(post.fen())]
        for s in then:
            try:
                mv=b2.parse_san(s.rstrip('+#')); b2.push(mv); seq.append(key(b2.fen()))
                if s.endswith('#') and not b2.is_checkmate(): errs.append('then not mate '+s)
                if s.endswith('+') and not b2.is_check(): errs.append('then not check '+s)
                if not s.endswith(('+','#')) and b2.is_check(): errs.append('then gives check, SAN lacks +: '+s)
            except Exception as e: errs.append(f'then illegal: {s} {e!r}'); break
        if then and not any('then' in e for e in errs):
            if (isgame or not move) and not line and not whatif:
                st0=ply+(1 if move else 0); gm=SANS[st0:st0+len(then)]
                proved.append('the continuation '+' '.join(then)+(' is what was played in the game' if [x.rstrip('+#') for x in gm]==[x.rstrip('+#') for x in then] else ' is legal move by move'))
            else: proved.append('the continuation '+' '.join(then)+' is legal move by move')
        for tok in rec['facts'].split(): chk_fact(tok,pre,post,b2,errs,proved)
        kind='whatif' if whatif else ('general' if general else ('line' if line else 'game'))
        board={'kind':kind,'fen':pre.fen()}
        if whatif: board['whatifChange']=whatif; board['whatifNote']='a hypothetical board: the real game board from.fen with '+', '.join(f"the piece on {c.split('-')[0]} moved to {c.split('-')[1]}" for c in whatif)+' (no move sequence reaches it); legal position, checked by code'
        if move: board['move']=move; board['moveIsGameMove']=isgame
        if then: board['then']=then
        if not line and not whatif:
            board['ply']=ply+1 if (move and isgame) else ply
            board['fenPly']=ply
        board['from']={'ply':ply,'fen':G[ply]['fen'],'game':gi}
        board['game']=gi
        board['line']=line
        if general: board['saidOn']='line' if line else 'game'
        board['sideToMove']='white' if pre.turn else 'black'
        seen=seq
    out['board']=board
    out['whose']={'s':'student','o':'opponent','b':'both','n':'n/a'}[rec['whose']]
    ev=[]
    # screen confirmation: the idea board (before or after the named move) equal to a frame read within 30 s
    best=None
    if pre is not None:
        for (ts,k,src) in SCR:
            if k in seen[:2] and abs(ts-t)<=30:
                d=abs(ts-t)
                if best is None or d<best[0]: best=(d,ts,src,'before' if k==seen[0] else 'after')
    last=[s for s in SCR if s[0]<=t+0.01]
    live=(t<=LIVE_END) or (979<=t<=1553.0)
    if live: ev.append('live game' if gi==0 else 'live, second game (chess.com 6017411483)')
    else: ev.append('post-game review' if gi==0 else 'post-game review of the second game')
    if best:
        out['screenConfirmed']={'t':best[1],'gapSeconds':round(best[0],1),'boardPart':best[3],'source':best[2]}
        ev.append(f"the idea board ({best[3]} the named move) is the board read off the screen at {best[1]}s ({best[2]})")
        out['evidenceKind']='screen+words'
    else:
        out['evidenceKind']='words+game-order' if live else 'words+replay'
        if pre is not None:
            ev.append('no frame read of this exact board within 30 s; the board is fixed by the moves he names'+(', in game order' if live else ' and replayed from the game'))
    if proved: ev.append('checked by code: '+'; '.join(proved))
    if rec['note']: ev.append(rec['note'])
    if rec['inf']: out['inferredMoves']=rec['inf']
    if rec['facts']: out['checks']=rec['facts'].split()
    out['evidence']='. '.join(ev)
    if rec['cont'] is not None: out['continues']=rec['cont']
    if st=='m':
        out['status']='mapped'; out['confidence']='proven'; out['hasWhy']=bool(rec['why'])
        if not rec['why'] and 'reason to be computed' not in rec['note']: out['evidence']+='. Reason to be computed from the board'
    elif st.startswith('sa:'):
        out['status']='set-aside'; out['why']=st[3:]; out['confidence']='proven'
    elif st.startswith('u:'):
        a=st[2:].split('|'); out['status']='unmapped'; out['reason']=a[0]; out['wouldSettle']=a[1] if len(a)>1 else ''; out['confidence']='unsure'
    if rec['hl']: out['humanLine']={'kind':rec['hl'][0],'moment':rec['hl'][1],'gist':rec['hl'][2]}
    if rec['id'] in ENG: out['engine']=ENG[rec['id']]
    fl=rec['flag'] or FLG.get(rec['id'])
    if fl: out['checkerFlag']=fl
    if g:
        out['goldBoardWas']={'fen':g.get('fen'),'screenCheck':g.get('screenCheck'),'screenFen':g.get('screenFen')}
        out['goldBoardKept']=(pre is not None and st=='m' and key(g.get('fen') or 'x x') in seen[:2])
    return out,errs
def run(write=True):
    for f in sorted(glob.glob('/home/claude/mapwork5/recs_*.py')): exec(open(f).read(),{'r':r})
    outs=[];bad=0
    for i in sorted(RECS):
        o,e=build(RECS[i]); outs.append(o)
        if e: bad+=1; print('FAIL',i,e)
    print('records',len(outs),'gold',len(gold),'missing',[i for i in range(len(gold)) if i not in RECS],'fails',bad)
    if write: json.dump({'video':VID,'ideas':len(gold),'records':outs},open('/home/claude/mapwork5/map.json','w'),indent=1,ensure_ascii=False)
    return outs
if __name__=='__main__': run()
