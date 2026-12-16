"""Independent replay of audit-reports/map--26ZXZEiudhA.json. Reads only the map and the game record."""
import json,sys,re,glob,chess

MAP=sys.argv[1] if len(sys.argv)>1 else '/home/claude/wt-map5/audit-reports/map--26ZXZEiudhA.json'
m=json.load(open(MAP)); recs=m['records']
GS=[g['moves'] for g in json.load(open('/home/claude/wt-r1/data/danya-build-benchmark-r1/clocks.json'))['26ZXZEiudhA']]  # game 0 = benchmark game, game 1 = the second game (6017411483)
G=GS[0]
gold=json.load(open('/home/claude/wt-map5/data/danya-gold-transcript/26ZXZEiudhA.json'))['ideas']
PT={'P':1,'N':2,'B':3,'R':4,'Q':5,'K':6}
fails=[]
def F(i,msg): fails.append((i,msg))
def push(b,s):
    mv=b.parse_san(s.rstrip('+#')); b.push(mv)
    if s.endswith('#') and not b.is_checkmate(): raise ValueError(s+' is not mate')
    if s.endswith('+') and not b.is_check(): raise ValueError(s+' is not check')
    if not s.endswith(('+','#')) and b.is_check(): raise ValueError(s+' gives check but is written without +')
ids=[r['id'] for r in recs]
if sorted(ids)!=list(range(len(ids))) or len(ids)<len(gold): F(-1,'ids are not 0..n-1 exactly once, covering every gold idea')
cnt={'mapped':0,'set-aside':0,'unmapped':0}
src_extra=''
for r in recs:
    i=r['id']; cnt[r['status']]+=1
    if i<len(gold) and abs(r['t']-gold[i]['t'])>1e-6: F(i,'t differs from gold')
    if i>=len(gold) and not r.get('added'): F(i,'record beyond the gold list without added mark')
    if r['link']!=f"https://youtu.be/26ZXZEiudhA?t={int(r['t'])}": F(i,'link')
    if not r.get('gist') or len(r['gist'])<12: F(i,'gist missing')
    if r['status']=='mapped' and r.get('confidence')!='proven': F(i,'mapped but not proven')
    if r['status']=='unmapped' and not (r.get('reason') and r.get('wouldSettle')): F(i,'unmapped without reason/wouldSettle')
    if r['status']=='set-aside' and not r.get('why'): F(i,'set-aside without why')
    if 'continues' in r and r['continues'] not in ids: F(i,'continues unknown id')
    b=r['board']
    if b.get('kind') in ('none',):
        if r['status']=='mapped': F(i,'mapped without a board')
        continue
    if not b.get('fen'):
        if r['status']=='mapped' and b.get('kind')!='general': F(i,'mapped without fen')
        continue
    fr=b['from']; G=GS[fr.get('game',0)]
    if b.get('game',0)!=fr.get('game',0): F(i,'board.game differs from from.game')
    if G[fr['ply']]['fen']!=fr['fen']: F(i,'from.fen is not the game position at from.ply'); continue
    x=chess.Board(fr['fen'])
    if b['kind']=='whatif':
        for ch in b.get('whatifChange',[]):
            a_,b_=ch.split('-'); p=x.remove_piece_at(chess.parse_square(a_))
            if p is None or x.piece_at(chess.parse_square(b_)): F(i,'whatif change impossible '+ch)
            x.set_piece_at(chess.parse_square(b_),p)
        x.castling_rights=chess.BB_EMPTY; x.clear_stack()
        if not x.is_valid(): F(i,'whatif board not legal')
        if x.fen().split()[:2]!=b['fen'].split()[:2]: F(i,'whatif change does not reach board.fen'); continue
        x=chess.Board(b['fen'])
    else:
      try:
        for s in b['line']: push(x,s)
      except Exception as e: F(i,f'line illegal: {e}'); continue
      if x.fen()!=b['fen']: F(i,'replayed line does not reach board.fen'); continue
    if b['kind']=='game' and b['line']: F(i,'game board with a line')
    if b['kind']=='line' and not b['line']: F(i,'line board without a line')
    pre=x.copy(); post=x.copy()
    if 'move' in b:
        try: push(post,b['move'])
        except Exception as e: F(i,f'move illegal: {e}'); continue
        isgame=(not b['line']) and b['kind']!='whatif' and fr['ply']<len(G)-1 and G[fr['ply']+1]['san'].rstrip('+#')==b['move'].rstrip('+#')
        if isgame!=b.get('moveIsGameMove'): F(i,'moveIsGameMove flag wrong')
        if isgame and b.get('ply')!=fr['ply']+1: F(i,'ply of the game move wrong')
        # whose vs mover (skip general ideas)
        mover='student' if pre.turn==chess.WHITE else 'opponent'
    pt=post.copy()
    try:
        for s in b.get('then',[]): push(pt,s)
    except Exception as e: F(i,f'then illegal: {e}'); continue
    for tok in r.get('checks',[]):
        try:
            if re.fullmatch(r'[wb][PNBRQK][a-h][1-8]',tok):
                p=pre.piece_at(chess.parse_square(tok[2:])); ok=p and p.color==(tok[0]=='w') and p.piece_type==PT[tok[1]]
            elif re.fullmatch(r'p[wb][PNBRQK][a-h][1-8]',tok):
                p=post.piece_at(chess.parse_square(tok[3:])); ok=p and p.color==(tok[1]=='w') and p.piece_type==PT[tok[2]]
            elif tok[0]=='-': ok=pre.piece_at(chess.parse_square(tok[1:])) is None
            elif tok[:2]=='N:':
                y=pt.copy(); y.push(chess.Move.null()); push(y,tok[2:]); ok=True
            elif tok[:2] in('V:','U:'):
                y=(pt if tok[0]=='V' else pre).copy()
                for s in tok[2:].split(','): push(y,s)
                ok=True
            elif tok[:2]=='Z:':
                _,c,sq,n=tok.split(':'); ok=len(pt.attackers(c=='w',chess.parse_square(sq)))==int(n)
            elif tok[:2]=='X:':
                _,c,sq,n=tok.split(':'); ok=len(pt.attackers(c=='w',chess.parse_square(sq)))>=int(n)
            else: ok=False
        except Exception as e: ok=False; tok=f'{tok} ({e})'
        if not ok: F(i,'check failed: '+tok)
# screen confirmations: the claimed frame read exists and equals the board before/after the move
key=lambda f:' '.join(f.split(' ')[:2])
SCR=[(x['t'],key(x['fen'])) for x in json.load(open('/home/claude/haiku/bank-full/26ZXZEiudhA.json'))['moves'] if not (x.get('gameId') or x.get('boardSource')=='recovered')]  # recovered boards are not frame reads
for gi,x in enumerate(gold):
    if x.get('screenFen'): SCR.append((x['t'],key(x['screenFen'])))
    elif x.get('screenCheck') in ('match','set from screen') and x.get('fen'): SCR.append((x['t'],key(x['fen'])))
nconf=0
for r in recs:
    sc=r.get('screenConfirmed')
    if not sc: continue
    b=r['board']; pre=chess.Board(b['fen']); post=pre.copy()
    if 'move' in b: post.push_san(b['move'].rstrip('+#'))
    want=key(pre.fen()) if sc['boardPart']=='before' else key(post.fen())
    if not any(abs(t-sc['t'])<1e-6 and k==want for t,k in SCR): F(r['id'],'screenConfirmed claim not backed by a frame read')
    elif abs(sc['t']-r['t'])>30: F(r['id'],'screen read more than 30 s away')
    else: nconf+=1
print('screen-confirmed boards verified',nconf)
# six-word guard against his captions
words=lambda s: re.findall(r"[a-z0-9']+",s.lower())
src=' '.join(open(f).read() for f in glob.glob('/home/claude/haiku/in/26ZXZEiudhA/c*.txt'))
sw=words(src); grams=set(tuple(sw[k:k+6]) for k in range(len(sw)-5))
for r in recs:
    for fld in ('gist','evidence','reason','wouldSettle','why'):
        txt=r.get(fld) or ''
        if r.get('humanLine') and fld=='gist': txt+=' . '+r['humanLine']['gist']
        w=words(txt)
        for k in range(len(w)-5):
            if tuple(w[k:k+6]) in grams: F(r['id'],f'6-word run shared with his captions in {fld}: '+' '.join(w[k:k+6])); break
print('records',len(recs),cnt)
print('FAILURES',len(fails))
for f in fails: print('  ',f)
