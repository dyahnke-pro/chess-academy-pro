import json,re,glob,sys,chess
sys.path.insert(0,'/home/claude/mapcheck2')
from lib import G,SANS,at
VID='358seoKegqA'
LIVE_END=2017.6
gold=json.load(open('/home/claude/wt-b1/data/danya-gold-r4/358seoKegqA.json'))['ideas']
FEN2PLY={m['fen'].split(' ')[0]+' '+m['fen'].split(' ')[1]:m['ply'] for m in G}
# screen timeline (live part) from the chunks: (t, ply)
scr=[]
for f in sorted(glob.glob('/home/claude/haiku/in/358seoKegqA/c0*.txt')):
    for b in open(f).read().split('\n\n'):
        m=re.match(r'\[(?:TARGET|context) i=(\d+) t=([\d.]+)\]',b); fm=re.search(r'FEN: (\S+ \S)',b)
        if m and fm and fm.group(1) in FEN2PLY: scr.append((float(m.group(2)),int(m.group(1)),FEN2PLY[fm.group(1)],f[-8:-4]))
scr=sorted(set(scr))
BANK=json.load(open('/home/claude/haiku/bank-full/358seoKegqA.json'))['moves']
RECOV={x['t'] for x in BANK if x.get('boardSource')=='recovered'}
def screen_at(t):
    last=None
    for tt,i,p,c in scr:
        if tt<=t+0.01: last=(tt,i,p,c)
    return last
RECS={}
PIN='c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 Bb4'
def r(id,B,gist,whose,st='m',cont=None,facts='',note='',inf=None,hl=None,why=True,flag=None):
    assert id not in RECS,id
    RECS[id]=dict(id=id,B=B,gist=gist,whose=whose,st=st,cont=cont,facts=facts,note=note,inf=inf,hl=hl,why=why,flag=flag)
PIECE={'P':chess.PAWN,'N':chess.KNIGHT,'B':chess.BISHOP,'R':chess.ROOK,'Q':chess.QUEEN,'K':chess.KING}
def chk_fact(tok,pre,post,errs,proved):
    def pc(b,t):
        col=chess.WHITE if t[0]=='w' else chess.BLACK; p=b.piece_at(chess.parse_square(t[2:4]))
        return p is not None and p.color==col and p.piece_type==PIECE[t[1]]
    names={'P':'pawn','N':'knight','B':'bishop','R':'rook','Q':'queen','K':'king'}
    if re.fullmatch(r'[wb][PNBRQK][a-h][1-8]',tok):
        ok=pc(pre,tok); proved.append(f"{'White' if tok[0]=='w' else 'Black'} {names[tok[1]]} on {tok[2:]}")
    elif re.fullmatch(r'p[wb][PNBRQK][a-h][1-8]',tok):
        ok=pc(post,tok[1:]); proved.append(f"after the move: {'White' if tok[1]=='w' else 'Black'} {names[tok[2]]} on {tok[3:]}")
    elif tok.startswith('-'):
        ok=pre.piece_at(chess.parse_square(tok[1:])) is None; proved.append(f"{tok[1:]} is empty")
    elif tok.startswith('N:'):   # threat: legal for the side NOT to move on the described board
        b=post.copy(); b.push(chess.Move.null()); san=tok[2:]
        try:
            mv=b.parse_san(san.rstrip('#+')); b.push(mv); ok=True
            if san.endswith('#'): ok=b.is_checkmate()
            elif san.endswith('+'): ok=b.is_check()
            proved.append(f"if it were the other side's move, {san} is legal"+(' and is mate' if san.endswith('#') else ' and is check' if san.endswith('+') else ''))
        except Exception as e: ok=False
    elif tok.startswith('V:') or tok.startswith('U:'):   # V: variation legal from the board after the move/then ; U: from the board before the move
        b=(post if tok[0]=='V' else pre).copy(); seq=tok[2:].split(',')
        try:
            for s in seq:
                mv=b.parse_san(s.rstrip('#+')); 
                b.push(mv)
                if s.endswith('#') and not b.is_checkmate(): raise ValueError('not mate '+s)
                if s.endswith('+') and not b.is_check(): raise ValueError('not check '+s)
            ok=True; proved.append(('from the board after the line: ' if tok[0]=='V' else 'from the idea board: ')+' '.join(seq)+' is legal'+(' and ends in mate' if seq[-1].endswith('#') else ''))
        except Exception as e: ok=False; errs.append(f'{tok}: {e!r}')
    elif tok.startswith('X:'):   # attackers: X:b:h3:2 -> black attacks h3 at least 2 times on post board
        _,c,sq,n=tok.split(':'); col=chess.WHITE if c=='w' else chess.BLACK
        k=len(post.attackers(col,chess.parse_square(sq))); ok=k>=int(n); proved.append(f"{'White' if c=='w' else 'Black'} attacks {sq} {k} time(s) on the board after the line")
    else: ok=False
    if not ok: errs.append('fact failed: '+tok)
def build(rec):
    g=gold[rec['id']]; t=g['t']; out={'id':rec['id'],'t':t,'link':f"https://youtu.be/{VID}?t={int(t)}",'gist':rec['gist'],'kind':g['kind']}
    errs=[]; proved=[]
    B=rec['B']; general=False
    st=rec['st']
    if B is None:
        board={'kind':'general','fen':None,'noBoard':True}
        pre=post=None
    else:
        if B.startswith('G:'): general=True; B=B[2:]
        parts=B.split('|')
        if len(parts)==5 and parts[2]=='': del parts[2]
        elif len(parts)==4 and parts[1]!='' and parts[2]=='' and len(parts[3].split())==1: parts=[parts[0],parts[1],parts[3],'']
        assert len(parts)<=4,B
        parts=(parts+['','','',''])[:4]
        ply=int(parts[0]); line=parts[1].replace('PIN',PIN).split(); move=parts[2].strip(); then=parts[3].split()
        try: pre=at(ply,line)
        except Exception as e: errs.append(f'line illegal: {e!r}'); pre=at(ply)
        post=pre.copy(); mply=None; isgame=False
        if move:
            try:
                mv=pre.parse_san(move.rstrip('+#')); post.push(mv)
                if move.endswith('#') and not post.is_checkmate(): errs.append('move not mate')
                if move.endswith('+') and not post.is_check(): errs.append('move not check')
                if not move.endswith(('+','#')) and post.is_check(): errs.append('move gives check but SAN has no +')
                isgame = (not line) and ply<len(SANS) and SANS[ply].rstrip('+#')==move.rstrip('+#')
                proved.append(f"{move} is legal on the board"+(f" and is the game move (ply {ply+1})" if isgame else ''))
            except Exception as e: errs.append(f'move illegal: {move} {e!r}')
        b2=post.copy()
        for s in then:
            try:
                mv=b2.parse_san(s.rstrip('+#')); b2.push(mv)
                if s.endswith('#') and not b2.is_checkmate(): errs.append('then not mate '+s)
                if s.endswith('+') and not b2.is_check(): errs.append('then not check '+s)
                if not s.endswith(('+','#')) and b2.is_check(): errs.append('then gives check, SAN lacks +: '+s)
            except Exception as e: errs.append(f'then illegal: {s} {e!r}'); break
        if then and not any('then' in e for e in errs):
            if isgame or not move:
                gm=SANS[ply+(1 if move else 0):ply+(1 if move else 0)+len(then)]
                if [x.rstrip('+#') for x in gm]==[x.rstrip('+#') for x in then]: proved.append('the continuation '+' '.join(then)+' is what was played in the game')
                else: proved.append('the continuation '+' '.join(then)+' is legal move by move')
            else: proved.append('the continuation '+' '.join(then)+' is legal move by move')
        post_then=b2
        for tok in rec['facts'].split():
            chk_fact(tok,pre,post_then if tok[:2] in('V:','X:','N:') else post,errs,proved) if not tok.startswith('N:') else chk_fact(tok,pre,post_then,errs,proved)
        kind='general' if general else ('line' if line else 'game')
        board={'kind':kind,'fen':pre.fen()}
        if move: board['move']=move; board['moveIsGameMove']=isgame
        if then: board['then']=then
        if not line:
            board['ply']=ply+1 if (move and isgame) else ply
            board['fenPly']=ply
        board['from']={'ply':ply,'fen':G[ply]['fen']}
        board['line']=line
        if general: board['saidOn']='line' if line else 'game'
        if 'PIN' in rec['B']: board['otherOpening']='Sicilian, pin variation (1.e4 c5 2.Nf3 e6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 Bb4)'
        board['sideToMove']='white' if pre.turn else 'black'
    out['board']=board
    out['whose']={'s':'student','o':'opponent','b':'both','n':'n/a'}[rec['whose']]
    # evidence
    ev=[]
    if t<=LIVE_END:
        s=screen_at(t)
        if s:
            if s[0] in RECOV:
                ev.append(f"live game; chunk {g.get('chunk')} — no screen read at {s[0]}s (entry i={s[1]}): the source timeline shows ply {s[2]} but that board was recovered from move order and lags behind the game, so the board here is fixed by the moves he names, in game order")
                out['evidenceKind']='words+game-order'
            else:
                ev.append(f"live game; chunk {g.get('chunk')} — the board on screen at {s[0]}s (entry i={s[1]}) is the game after ply {s[2]}")
            if B is not None and s[0] not in RECOV and abs(s[2]-int(B.replace('G:','').split('|')[0]))>3: out['screenGap']=f"screen ply {s[2]} vs board ply {int(B.replace('G:','').split('|')[0])}"
        out.setdefault('evidenceKind','screen+words')
    else:
        ev.append(f"post-game review, chunk {g.get('chunk')}; no screen read exists for the review (the chunks hold only the final position after the game), so the board is rebuilt from the moves he names and replayed")
        out['evidenceKind']='words+replay'
    if proved: ev.append('checked by code: '+'; '.join(proved))
    if rec['note']: ev.append(rec['note'])
    if rec['inf']: out['inferredMoves']=rec['inf']
    if rec['facts']: out['checks']=rec['facts'].split()
    out['evidence']='. '.join(ev)
    if rec['cont'] is not None: out['continues']=rec['cont']
    if st=='m':
        out['status']='mapped'; out['confidence']='proven'; out['hasWhy']=bool(rec['why'])
    elif st.startswith('sa:'):
        out['status']='set-aside'; out['why']=st[3:]; out['confidence']='proven'
    elif st.startswith('u:'):
        a=st[2:].split('|'); out['status']='unmapped'; out['reason']=a[0]; out['wouldSettle']=a[1] if len(a)>1 else ''; out['confidence']='unsure'
    if rec['hl']: out['humanLine']={'kind':rec['hl'][0],'moment':rec['hl'][1],'gist':rec['hl'][2]}
    if rec['flag']: out['checkerFlag']=rec['flag']
    if rec.get('checked'): out['mapCheck']='changed by the map check (audit-reports/mapcheck--358seoKegqA.md)'
    out['goldBoardWas']={'fen':g.get('fen'),'boardKind':g.get('boardKind'),'boardCheck':g.get('boardCheck'),'line':g.get('boardLine')}
    out['goldBoardKept']= (B is not None and st=='m' and (g.get('fen') or '').split(' ')[0] in (pre.fen().split(' ')[0],post.fen().split(' ')[0]))
    return out,errs
def ov(id,**kw):
    assert id in RECS,id
    for k,v in kw.items():
        assert k in RECS[id],(id,k)
        if k=='note' and v.startswith('+'): RECS[id]['note']=(RECS[id]['note']+'. ' if RECS[id]['note'] else '')+v[1:]
        else: RECS[id][k]=v
    RECS[id]['checked']=True
gold.append({'t':2756.6,'kind':'move-purpose','chunk':'c043','fen':None,'boardKind':None,'boardCheck':None,'boardLine':None,'idea':'(added by map check) review: Black can stop Rb4 with a5'})
def run(write=True):
    import importlib
    for f in sorted(glob.glob('/home/claude/mapcheck2/recs_*.py')): exec(open(f).read(),{'r':r,'o':ov,'RECS':RECS,'PIN':PIN})
    outs=[];bad=0
    for i in range(len(gold)):
        if i not in RECS: continue
        o,e=build(RECS[i]); outs.append(o)
        if e: bad+=1; print('FAIL',i,e)
    # 6-word quote guard is run separately
    print('records',len(outs),'of',len(gold),'missing',[i for i in range(len(gold)) if i not in RECS][:40],'fails',bad)
    if write: json.dump({'video':VID,'ideas':len(gold),'records':outs},open('/home/claude/mapcheck2/map.json','w'),indent=1)
    return outs
if __name__=='__main__': run()
