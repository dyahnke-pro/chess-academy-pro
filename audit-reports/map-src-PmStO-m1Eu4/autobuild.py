"""First pass for PmStO-m1Eu4 (bench r8, student Black): every gold idea's board is located in the game record by code
(exact game position, or a short legal line from a game position), its named moves replayed, screen evidence by the
30-second rule against the bank's frame reads. Ideas whose board cannot be proven this way stay UNMAPPED with the reason.
Nothing here is a hand reading of his words; that pass is still owed."""
import json,sys,re,chess,glob
VID=sys.argv[2] if len(sys.argv)>2 else 'PmStO-m1Eu4'; BENCH=sys.argv[3] if len(sys.argv)>3 else 'r8'; SEAT_BLACK=(sys.argv[4]=='black') if len(sys.argv)>4 else True
gold=json.load(open(f'/home/claude/wt-b1/data/danya-gold-{BENCH}/{VID}.json')); I=gold['ideas']; LIVE_END=gold['gameEndsAt']
GM=json.load(open(f'/home/claude/wt-r1/data/danya-build-benchmark-{BENCH}/clocks.json'))[VID][0]
G=GM['moves']; SANS=[m['san'] for m in G[1:]]
key=lambda f:' '.join(f.split(' ')[:4])
k2=lambda f:' '.join(f.split(' ')[:2])
PLY={key(m['fen']):i for i,m in enumerate(G)}
SCR=sorted((x['t'],k2(x['fen']),f"source timeline entry at {x['t']}s") for x in json.load(open(f'/home/claude/haiku/bank-full/{VID}.json'))['moves'] if not (x.get('gameId') or x.get('boardSource')=='recovered'))
def at(p):
    b=chess.Board()
    for s in SANS[:p]: b.push_san(s)
    assert b.fen()==G[p]['fen']; return b
def tryseq(b,ms):
    out=[]; x=b.copy()
    for s in ms:
        try: mv=x.parse_san(s.rstrip('+#'))
        except Exception: break
        out.append(x.san(mv)); x.push(mv)
    return out,x
SETASIDE={'other-game':'off-board: other game','history':'remark'}
recs=[]
for i,g in enumerate(I):
    t=g['t']; o={'id':i,'t':t,'link':f"https://youtu.be/{VID}?t={int(t)}",'gist':g['idea'],'kind':g.get('kind')}
    ms=[m for m in g.get('moves',[]) if m]
    if g.get('kind') in SETASIDE:
        o.update(board={'kind':'none','fen':None},whose='n/a',status='set-aside',why=SETASIDE[g['kind']],confidence='proven',evidenceKind='words+game-order' if t<=LIVE_END else 'words+replay',evidence='set aside by the kind of idea (first pass)'); recs.append(o); continue
    f=g.get('fen'); board=None; why=''
    if f and key(f) in PLY:
        p=PLY[key(f)]; b=at(p); line=[]
        seq,_=tryseq(b,ms)
        if ms and not seq and p>0:
            pb=at(p-1); s2,_=tryseq(pb,ms)
            if s2 and s2[0].rstrip('+#')==SANS[p-1].rstrip('+#'): p=p-1; b=pb; seq=s2
        board=(p,line,seq)
    elif f:
        # a line: a game position from which a legal prefix of the named moves reaches the gold board
        for q in range(len(G)):
            b=at(q); x=b.copy(); line=[]
            for s in ms:
                try: mv=x.parse_san(s.rstrip('+#'))
                except Exception: break
                line.append(x.san(mv)); x.push(mv)
                if key(x.fen())==key(f): break
            if line and key(x.fen())==key(f):
                rest=ms[len(line):]; seq,_=tryseq(x,rest); board=(q,line,seq); break
    if board is None:
        o.update(board={'kind':'none','fen':None},whose='n/a',status='unmapped',reason='the gold board is not a game position and no line of the moves he names reaches it' if f else 'no board in the gold (frame unreadable)',wouldSettle='a hand reading of his words at this second',confidence='unsure',evidenceKind='words+game-order' if t<=LIVE_END else 'words+replay',evidence='')
        recs.append(o); continue
    p,line,seq=board; pre=at(p)
    for s in line: pre.push_san(s)
    bd={'kind':'line' if line else ('general' if g.get('about')=='general' and not seq else 'game'),'fen':pre.fen()}
    post=None; proved=[]
    if seq:
        mv=seq[0]; post=pre.copy(); post.push_san(mv); isg=(not line) and p<len(SANS) and SANS[p].rstrip('+#')==mv.rstrip('+#')
        bd['move']=mv; bd['moveIsGameMove']=isg; proved.append(f"{mv} is legal on the board"+(f" and is the game move (ply {p+1})" if isg else ''))
        if len(seq)>1: bd['then']=seq[1:]; proved.append('the continuation '+' '.join(seq[1:])+' is legal move by move')
    if not line: bd['ply']=p+1 if (seq and bd['moveIsGameMove']) else p; bd['fenPly']=p
    bd['from']={'ply':p,'fen':G[p]['fen'],'game':0}; bd['game']=0; bd['line']=line; bd['sideToMove']='white' if pre.turn else 'black'
    if bd['kind']=='general': bd['saidOn']='game'
    o['board']=bd
    mover=pre.turn if seq else None
    o['whose']='n/a' if mover is None else ('student' if (mover==chess.BLACK)==SEAT_BLACK else 'opponent')
    if mover is None: o['whose']='both'
    live=t<=LIVE_END; ev=['live game' if live else 'post-game review']
    seen=[k2(pre.fen())]+([k2(post.fen())] if post else [])
    best=None
    for ts,k,src in SCR:
        if k in seen and abs(ts-t)<=30 and (best is None or abs(ts-t)<best[0]): best=(abs(ts-t),ts,src,'before' if k==seen[0] else 'after')
    if best:
        o['screenConfirmed']={'t':best[1],'gapSeconds':round(best[0],1),'boardPart':best[3],'source':best[2]}; o['evidenceKind']='screen+words'
        ev.append(f"the idea board ({best[3]} the named move) is the board read off the screen at {best[1]}s ({best[2]})")
    else:
        o['evidenceKind']='words+game-order' if live else 'words+replay'; ev.append('no frame read of this exact board within 30 s; the board is the gold board located in the game record'+(f' through the line {" ".join(line)}' if line else ''))
    if proved: ev.append('checked by code: '+'; '.join(proved))
    o['evidence']='. '.join(ev)
    o['status']='mapped'; o['confidence']='first-pass (board from the gold, located and replayed by code; his words not yet read here)'
    o['hasWhy']=bool(re.search(r'\b(because|so that|so |to |since|which|wins|threat|attack|weak|stop|prevent|trap|loses|hangs)',g['idea'],re.I))
    o['goldBoardWas']={'fen':f,'boardCheck':g.get('boardCheck'),'boardKind':g.get('boardKind')}; o['goldBoardKept']=True
    o['firstPass']=True
    recs.append(o)
import collections
c=collections.Counter(r['status'] for r in recs)
print(c, collections.Counter(r['board']['kind'] for r in recs if r['status']=='mapped'), sum(1 for r in recs if r.get('screenConfirmed')))
json.dump({'video':VID,'title':json.load(open(f'/home/claude/haiku/bank-full/{VID}.json')).get('title'),'seat':'black' if SEAT_BLACK else 'white','game':f"{GM['white']} (White) - {GM['black']} (Black), chess.com {GM['gameId']}, {len(SANS)} plies; clocks.json index 0, bench {BENCH}; the student plays {'Black' if SEAT_BLACK else 'White'}",
  'ideas':len(I),'records_total':len(recs),'stage':'FIRST PASS: boards located by code from the gold, not yet read idea by idea against his words','counts':dict(c),'records':recs},open(sys.argv[1],'w'),indent=1,ensure_ascii=False)
