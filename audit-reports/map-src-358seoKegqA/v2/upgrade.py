"""Brings the 2026-12-15 map of 358seoKegqA (map-v1.json) up to the method of 1671V8LrEwk / 26ZXZEiudhA:
board.game, screenConfirmed from frame reads (30 s window), set-asides re-checked (recs_e.py), what-if boards,
engine notes at depth 18 (eng18.jsonl, engnotes_e.py)."""
import json,re,sys,os,chess
H=os.path.dirname(os.path.abspath(__file__))
VID='358seoKegqA'; LIVE_END=2017.6
G=json.load(open('/home/claude/wt-r1/data/danya-build-benchmark-r4/clocks.json'))[VID][0]['moves']
SANS=[m['san'] for m in G[1:]]
gold=json.load(open('/home/claude/wt-b1/data/danya-gold-r4/358seoKegqA.json'))['ideas']
def at(ply,line=()):
    b=chess.Board()
    for s in SANS[:ply]: b.push_san(s)
    assert b.fen()==G[ply]['fen']
    for s in line: b.push_san(s)
    return b
key=lambda f:' '.join(f.split(' ')[:2])
# frame reads: the bank's boards that were read off the screen (recovered boards are rebuilt from the game record, not frame reads)
SCR=sorted((x['t'],key(x['fen']),f"source timeline entry at {x['t']}s") for x in json.load(open('/home/claude/haiku/bank-full/358seoKegqA.json'))['moves'] if not (x.get('gameId') or x.get('boardSource')=='recovered'))
PIECE={'P':1,'N':2,'B':3,'R':4,'Q':5,'K':6}; NM={'P':'pawn','N':'knight','B':'bishop','R':'rook','Q':'queen','K':'king'}
def push(b,s):
    mv=b.parse_san(s.rstrip('+#')); b.push(mv)
    if s.endswith('#') and not b.is_checkmate(): raise ValueError(s+' not mate')
    if s.endswith('+') and not b.is_check(): raise ValueError(s+' not check')
    if not s.endswith(('+','#')) and b.is_check(): raise ValueError(s+' gives check without +')
def facts(toks,pre,post,pt,errs,proved):
    for tok in toks:
        try:
            if re.fullmatch(r'[wb][PNBRQK][a-h][1-8]',tok):
                p=pre.piece_at(chess.parse_square(tok[2:])); ok=bool(p and p.color==(tok[0]=='w') and p.piece_type==PIECE[tok[1]]); proved.append(f"{'White' if tok[0]=='w' else 'Black'} {NM[tok[1]]} on {tok[2:]}")
            elif tok[0]=='-': ok=pre.piece_at(chess.parse_square(tok[1:])) is None; proved.append(f"{tok[1:]} is empty")
            elif tok[:2] in ('V:','U:'):
                y=(pt if tok[0]=='V' else pre).copy(); seq=tok[2:].split(',')
                for s in seq: push(y,s)
                ok=True; proved.append(('from the board after the line: ' if tok[0]=='V' else 'from the idea board: ')+' '.join(seq)+' is legal')
            else: ok=False
        except Exception as e: ok=False; errs.append(f'{tok}: {e!r}')
        if not ok: errs.append('fact failed: '+tok)
def screen(pre,post,t):
    seen=[key(pre.fen())]+([key(post.fen())] if post is not None else [])
    best=None
    for ts,k,src in SCR:
        if k in seen and abs(ts-t)<=30:
            d=abs(ts-t)
            if best is None or d<best[0]: best=(d,ts,src,'before' if k==seen[0] else 'after')
    return best
def boards_of(b):
    """rebuild pre/post from a v1 board"""
    x=chess.Board(b['fen']); post=None
    if b.get('move'): post=x.copy(); push(post,b['move'])
    return x,post
RECS={}
def r(id,spec,whose,why,fx,note,cont): RECS[id]=dict(spec=spec,whose=whose,why=why,fx=fx.split(),note=note,cont=cont)
exec(open(os.path.join(H,'recs_e.py')).read(),{'r':r})
def build_new(id,rec,old):
    errs=[]; proved=[]; spec=rec['spec']; general=False; whatif=None
    if spec.startswith('G:'): general=True; spec=spec[2:]
    if spec.startswith('W:'):
        spec=spec[2:]; p=(spec.split('|')+['','',''])[:4]; ply=int(p[0]); whatif=p[1].split(); line=[]; move=p[2]; then=p[3].split()
        pre=at(ply)
        for ch in whatif:
            a,b_=ch.split('-'); pc=pre.remove_piece_at(chess.parse_square(a))
            if pc is None or pre.piece_at(chess.parse_square(b_)): errs.append('whatif impossible '+ch)
            pre.set_piece_at(chess.parse_square(b_),pc)
        pre.castling_rights=chess.BB_EMPTY; pre.clear_stack()
        if not pre.is_valid(): errs.append('whatif board not legal')
    else:
        p=(spec.split('|')+['','',''])[:4]; ply=int(p[0]); line=p[1].split(); move=p[2]; then=p[3].split(); pre=at(ply,line)
    post=None; isgame=False; board={}
    if move:
        post=pre.copy(); push(post,move)
        isgame=(not line) and not whatif and SANS[ply].rstrip('+#')==move.rstrip('+#')
        proved.append(f"{move} is legal on the board"+(f" and is the game move (ply {ply+1})" if isgame else ''))
    pt=(post or pre).copy()
    for s in then: push(pt,s)
    if then: proved.append('the continuation '+' '.join(then)+(' is what was played in the game' if isgame and [x.rstrip('+#') for x in SANS[ply+1:ply+1+len(then)]]==[x.rstrip('+#') for x in then] else ' is legal move by move'))
    facts(rec['fx'],pre,post or pre,pt,errs,proved)
    kind='whatif' if whatif else ('general' if general else ('line' if line else 'game'))
    board={'kind':kind,'fen':pre.fen()}
    if whatif: board['whatifChange']=whatif; board['whatifNote']='a hypothetical board: the real game board from.fen with '+', '.join(f"the piece on {c.split('-')[0]} moved to {c.split('-')[1]}" for c in whatif)+' (no move sequence reaches it); legal position, checked by code'
    if move: board['move']=move; board['moveIsGameMove']=isgame
    if then: board['then']=then
    if not line and not whatif: board['ply']=ply+1 if isgame else ply; board['fenPly']=ply
    board['from']={'ply':ply,'fen':G[ply]['fen'],'game':0}; board['game']=0; board['line']=line
    if general: board['saidOn']='game'
    board['sideToMove']='white' if pre.turn else 'black'
    out={k:old[k] for k in ('id','t','link','gist','kind')}
    out['board']=board; out['whose']={'s':'student','o':'opponent','b':'both'}[rec['whose']]
    out['_pre']=pre; out['_post']=post; out['_proved']=proved; out['_note']=rec['note']
    out['checks']=rec['fx'] if rec['fx'] else None
    if rec['cont'] is not None: out['continues']=rec['cont']
    out['status']='mapped'; out['confidence']='proven'; out['hasWhy']=rec['why']
    out['setAsideBefore']=old['why']
    for k in ('humanLine','goldBoardWas'):
        if k in old: out[k]=old[k]
    return out,errs
# the six set-aside categories: opinion, remark, not-chess, off-board (people, clock, opponent), other game, garbled
CAT=[('off-board: people','off-board'),('off-board: clock','off-board'),('off-board: opponent','off-board'),('not-chess','not-chess'),('remark (another game','other game'),('remark','remark'),('judgement','opinion')]
def main():
    v1=json.load(open(os.path.join(H,'map-v1.json')))
    ENG={}
    for l in open(os.path.join(H,'eng18.jsonl')):
        x=json.loads(l); ENG[x['key']]=x
    ns={}; exec(open(os.path.join(H,'engnotes_e.py')).read(),ns); EN=ns['E']; FL=ns['F']
    recs=[]; bad=0
    for old in v1['records']:
        i=old['id']
        if i in RECS:
            o,errs=build_new(i,RECS[i],old)
            if errs: bad+=1; print('FAIL',i,errs)
            pre,post,proved,note=o.pop('_pre'),o.pop('_post'),o.pop('_proved'),o.pop('_note')
            if o['checks'] is None: o.pop('checks')
            prefix=None
        else:
            o=dict(old); b=o['board']=dict(old['board'])
            if b.get('from'): b['from']=dict(b['from'],game=0); b['game']=0
            if old['status']=='mapped' and b.get('fen'):
                pre,post=boards_of(b)
            else: pre=post=None
            ev=old['evidence']
            m=re.match(r'^(live game[;,].*?|post-game review.*?)(?:\. (?=[A-Z]|checked)|$)',ev)
            rest=ev[m.end():] if m else ev
            proved=None; note=rest
        live=o['t']<=LIVE_END
        ev=['live game' if live else 'post-game review']
        if o['status']=='mapped' and pre is not None:
            best=screen(pre,post,o['t'])
            if best:
                o['screenConfirmed']={'t':best[1],'gapSeconds':round(best[0],1),'boardPart':best[3],'source':best[2]}
                ev.append(f"the idea board ({best[3]} the named move) is the board read off the screen at {best[1]}s ({best[2]})")
                o['evidenceKind']='screen+words'
            else:
                o.pop('screenConfirmed',None)
                o['evidenceKind']='words+game-order' if live else 'words+replay'
                ev.append('no frame read of this exact board within 30 s; the board is fixed by the moves he names'+(', in game order' if live else ' and replayed from the game'))
        elif o['status']=='set-aside':
            o['evidenceKind']='words+game-order' if live else 'words+replay'
        o.pop('screenGap',None)
        if proved: ev.append('checked by code: '+'; '.join(proved))
        if note: ev.append(note.rstrip('.'))
        o['evidence']='. '.join(e for e in ev if e)
        if o['status']=='set-aside':
            w=o['why']; cat=next((c for p,c in CAT if w.startswith(p)),w)
            o['why']=cat
            if w!=cat: o['whyDetail']=w.replace('judgement','opinion')
        # engine
        b=o['board']
        if o['status']=='mapped' and b.get('fen'):
            k=b['fen']+'|'+(b.get('move') or '')
            if i in EN: o['engine']=EN[i]
            elif k in ENG:
                x=ENG[k]; s='d18 on this board: '+', '.join(f"{m} {v}" for m,v,_ in x['top'])
                if b.get('move'):
                    mv=b['move'].rstrip('+#')
                    tops=[m.rstrip('+#') for m,_,_ in x['top']]
                    if mv in tops: s+=f"; {b['move']} is "+('the best move' if tops.index(mv)==0 else f"number {tops.index(mv)+1}")
                    elif 'moveScore' in x: s+=f"; {b['move']} {x['moveScore']}"
                o['engine']=s
        if i in FL: o['checkerFlag']=FL[i]
        if i>=len(gold) and not o.get('added'): o['added']='by the mapper (idea in the transcript the gold list lacks)'
        recs.append(o)
    cnt={'mapped':0,'set-aside':0,'unmapped':0}; byb={}; sab={}
    for o in recs:
        cnt[o['status']]+=1
        if o['status']=='mapped': byb[o['board']['kind']]=byb.get(o['board']['kind'],0)+1
        if o['status']=='set-aside': sab[o['why']]=sab.get(o['why'],0)+1
    counts=dict(cnt,mappedByBoard=byb,setAsideBy=sab,hasWhyFalse=sum(1 for o in recs if o['status']=='mapped' and not o.get('hasWhy')),
                screenConfirmedMapped=sum(1 for o in recs if o['status']=='mapped' and o.get('screenConfirmed')),
                whatif=sum(1 for o in recs if o['board'].get('kind')=='whatif'),reMappedFromSetAside=sorted(RECS))
    how=dict(v1['how'])
    how['evidenceKind']={'screen+words':'the idea board (before or after the named move) equals a board read off the video frames within 30 s of the idea (screenConfirmed gives the second, the gap and the source). The only frame reads for this video are the 26 bank boards not marked recovered (t 30-420 s, and one at 1123 s); the chunks after 484 s carry recovered boards',
        'words+game-order':'live game, no frame read of this exact board within 30 s: the board is fixed by the moves he names, matched to the game order (the bank boards after 484 s are recovered from move order and lag the game, so they are not used)',
        'words+replay':'post-game review (t >= 2025 s): no frame read exists, the board is rebuilt from the moves he names and replayed; implied moves are listed in inferredMoves'}
    how['kinds']='game = a game position (a try from it is move/then); line = a position off the game, reached by board.line from a game position; general = a general idea tied to the board he says it on; whatif = a hypothetical board he asks about: the real game board from.fen with the change in whatifChange, not reachable by moves, checked legal by code'
    how['game']='one game: board.game and board.from.game are 0 (clocks.json index 0, he plays White)'
    how['engine']='engine notes and checkerFlag use local Stockfish 18-depth, multipv 3, on the record board (eng18.jsonl); scores are from White\'s side'
    how['setAsideRule']='re-checked 2026-12-16: an idea that sits on a board he names (a move, a piece, a square) is mapped, even as a verdict; ruling 2026-12-16: a board verdict naming no move is mapped as a general idea on its board when it is checkable (depth-18 engine agrees, or a checkerFlag gives the true version); pure opinion stays set aside, as do people, clock, stream notes and personal remarks. setAsideBefore keeps the old reason on every re-mapped record'
    how['selfCheck']='audit-reports/map-src-358seoKegqA/v2/selfcheck.py replays every record from the game record alone, verifies every screenConfirmed claim and every what-if change, and runs the six-word guard'
    out={'video':VID,'title':v1['title'],'seat':'white','game':'SenseiDanya (White) vs the opponent, one game, 136 plies, drawn; clocks.json index 0','ideas':v1['ideas'],'records_total':len(recs),
         'generatedAt':os.environ.get('GEN_AT','2026-12-16 UTC'),'counts':counts,'how':how,'records':recs}
    json.dump(out,open(sys.argv[1] if len(sys.argv)>1 else os.path.join(H,'map.json'),'w'),indent=1,ensure_ascii=False)
    print('fails',bad,json.dumps(counts))
main()

# add play/review sections (2026-12-16)
import subprocess
if len(sys.argv)>1: subprocess.run(['python3','/home/claude/wt-map6/audit-reports/map-sections/sections.py','358seoKegqA',sys.argv[1]],check=True)
