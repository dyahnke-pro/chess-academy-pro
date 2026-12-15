import json,glob,os,collections,chess,math,numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
R='/home/claude/wt-r1/'
HELD={'KNwKz9Ssi8c','Y-a6cV08zDM','lLkqjBOGgek'}
def key(f): return ' '.join(f.split(' ')[:4])
reads={}
for f in glob.glob(R+'data/danya-build-benchmark*/*reads*.jsonl'):
    for l in open(f):
        try: r=json.loads(l)
        except: continue
        ls=r.get('lines') or r.get('wide')
        if ls and (key(r['fen']) not in reads or len(ls)>len(reads[key(r['fen'])])): reads[key(r['fen'])]=ls
masters=json.load(open(R+'public/data/masters-continuations.json'))['positions']
gold={}
for d in sorted(glob.glob(R+'data/danya-gold*')):
    if not os.path.isdir(d) or 'transcript' in d: continue
    for f in glob.glob(d+'/*.json'):
        v=os.path.basename(f)[:-5]
        if v in HELD: continue
        j=json.load(open(f))
        if isinstance(j,dict) and 'ideas' in j and len(j['ideas'])>len(gold.get(v,[])): gold[v]=j['ideas']
def sc(l): return (100000-abs(l['mate']))*(1 if l['mate']>0 else -1) if l.get('mate') is not None else l['cp']
boards={}; byply=collections.defaultdict(dict)
for v,ideas in gold.items():
    for it in ideas:
        fen=it.get('fen')
        if not fen or it.get('boardKind')!='game': continue
        k=key(fen); B=boards.setdefault((v,k),{'fen':fen,'tries':set(),'ntry':0,'nall':0}); B['nall']+=1
        if it.get('boardPly') is not None: byply[(v,it.get('boardGame'))][it['boardPly']]=fen
        if it['about']!='try': continue
        B['ntry']+=1; b=chess.Board(fen)
        for s in it.get('moves',[]) or []:
            try: B['tries'].add(b.parse_san(s).uci()); break
            except Exception: continue
played={}
for (v,g),d in byply.items():
    for p,fen in d.items():
        nx=d.get(p+1)
        if not nx: continue
        b=chess.Board(fen)
        for m in b.legal_moves:
            b.push(m)
            if key(b.fen())==key(nx): played[(v,key(fen))]=m.uci(); b.pop(); break
            b.pop()
rows=[]
for (v,k),B in boards.items():
    ls=reads.get(k)
    if not ls: continue
    b=chess.Board(B['fen']); best=sc(ls[0])
    cand={}
    for i,l in enumerate(ls):
        if l.get('uci'): cand.setdefault(l['uci'][0],(i,sc(l)))
    extra=set(B['tries'])|({played[(v,k)]} if (v,k) in played else set())
    ms={}
    for e in masters.get(k,[]):
        try: ms[b.parse_san(e['san']).uci()]=e['games']
        except Exception: pass
    mt=sum(ms.values())
    for u in ms:
        if mt and ms[u]/mt>=0.1: extra.add(u)
    for u in extra: cand.setdefault(u,(9,None))
    lastto=None
    for u,(i,s) in cand.items():
        m=chess.Move.from_uci(u)
        if m not in b.legal_moves: continue
        pt=b.piece_type_at(m.from_square)
        att=0
        b.push(m)
        for sq in b.attacks(m.to_square):
            p=b.piece_at(sq)
            if p and p.color==b.turn and p.piece_type>pt: att=1
        b.pop()
        rows.append(dict(v=v,k=k,u=u,rank=i,inTop=int(i<9),isBest=int(i==0),gap=(min(best-s,600) if s is not None else 300),cap=int(b.is_capture(m)),chk=int(b.gives_check(m)),hits=att,
            played=int(played.get((v,k))==u),pop=(ms.get(u,0)/mt if mt else 0),book=int(mt>0),move=b.fullmove_number,y=int(u in B['tries']),hasTry=int(len(B['tries'])>0),decided=int(abs(best)>400)))
json.dump(rows,open('/home/claude/fit/try-rows2.json','w'))
print('boards with reads',len(set((r['v'],r['k']) for r in rows)),'of which he discusses a try',len(set((r['v'],r['k']) for r in rows if r['hasTry'])))
T=[r for r in rows if r['hasTry']]; Y=[r for r in T if r['y']]
print('discussed tries',len(Y))
def P(f,rs=T): a=[r for r in rs if f(r)]; return '%.2f (n=%d)'%(sum(r['y'] for r in a)/max(1,len(a)),len(a))
print('played move      ',P(lambda r:r['played']), ' not played',P(lambda r:not r['played']))
print('engine best      ',P(lambda r:r['isBest']), ' best&played',P(lambda r:r['isBest'] and r['played']),' best&notplayed',P(lambda r:r['isBest'] and not r['played']))
print('popular>=30% book',P(lambda r:r['pop']>=.3),' 10-30%',P(lambda r:.1<=r['pop']<.3),' in book pos but rare',P(lambda r:r['book'] and r['pop']<.1))
print('capture          ',P(lambda r:r['cap']),' check',P(lambda r:r['chk']),' hits bigger piece',P(lambda r:r['hits']))
print('outside top5     ',P(lambda r:not r['inTop']))
print('share of discussed tries that are: played %.2f, engine best %.2f, either %.2f, capture %.2f, popular>=10%% %.2f, none of these %.2f'%tuple(sum(f(r) for r in Y)/len(Y) for f in (lambda r:r['played'],lambda r:r['isBest'],lambda r:r['played'] or r['isBest'],lambda r:r['cap'],lambda r:r['pop']>=.1,lambda r:not(r['played'] or r['isBest'] or r['cap'] or r['pop']>=.1 or r['chk'] or r['hits']))))
# WHEN: boards with a try vs without
bs={}
for r in rows: bs.setdefault((r['v'],r['k']),r)
import statistics
def gap2(v,k):
    ls=reads[k]; return min(sc(ls[0])-sc(ls[1]),600) if len(ls)>1 else 600
A=[(gap2(v,k),r) for (v,k),r in bs.items()]
for nm,f in (('gap best-2nd <=20',lambda g,r:g<=20),('21-60',lambda g,r:20<g<=60),('61-150',lambda g,r:60<g<=150),('>150 (only move)',lambda g,r:g>150)):
    a=[r for g,r in A if f(g,r)]; print(' WHEN',nm,'P(he discusses a try)=%.2f n=%d'%(sum(r['hasTry'] for r in a)/max(1,len(a)),len(a)))
for nm,f in (('move<=10',lambda r:r['move']<=10),('11-20',lambda r:10<r['move']<=20),('21-35',lambda r:20<r['move']<=35),('>35',lambda r:r['move']>35),('decided >4 pawns',lambda r:r['decided']),('not decided',lambda r:not r['decided'])):
    a=[r for g,r in A if f(r)]; print(' WHEN',nm,'P=%.2f n=%d'%(sum(r['hasTry'] for r in a)/max(1,len(a)),len(a)))
# model on which move, leave-video-out
feats=['isBest','inTop','played','cap','chk','hits','pop','gapn']
for r in T: r['gapn']=r['gap']/100
X=np.array([[r[f] for f in feats] for r in T]); y=np.array([r['y'] for r in T]); vids=np.array([r['v'] for r in T])
aucs=[];top1=[];n=0
for v in sorted(set(vids)):
    tr=vids!=v; te=~tr
    if y[te].sum()==0 or y[te].sum()==te.sum(): continue
    m=LogisticRegression(max_iter=1000).fit(X[tr],y[tr]); p=m.predict_proba(X[te])[:,1]; aucs.append(roc_auc_score(y[te],p))
    Tt=[r for r,t in zip(T,te) if t]
    byb=collections.defaultdict(list)
    for r,pp in zip(Tt,p): byb[r['k']].append((pp,r['y']))
    for k,l in byb.items(): top1.append(max(l)[1]); 
m=LogisticRegression(max_iter=1000).fit(X,y)
print('held-out-video AUC %.3f (n videos %d); model top pick is a move he discusses on %.0f%% of boards'%(np.mean(aucs),len(aucs),100*np.mean(top1)))
print('weights:',{f:round(float(w),2) for f,w in zip(feats,m.coef_[0])},'intercept',round(float(m.intercept_[0]),2))
