# Does he explore the "most human reply"? Adds the app's human-move model
# probability (scripts/danya-fit/human-probs.ts) to the try candidate table
# and refits leave-one-video-out. Held-out videos are never in try-rows2.json.
import json,collections,sys,numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
rows=json.load(open('/home/claude/fit/try-rows2.json'))
H={}
for l in open('/home/claude/fit/human/probs.jsonl'):
    r=json.loads(l); H[r['k']]=r
RT=sys.argv[1] if len(sys.argv)>1 else '1500'
T=[r for r in rows if r['hasTry'] and r['k'] in H]
for r in T:
    pr=H[r['k']]['probs']; r['hp']=pr.get(r['u'],{}).get(RT,0.0)
    order=sorted(pr.items(),key=lambda kv:-kv[1].get(RT,0)); r['hrank']=next((i for i,(u,_) in enumerate(order) if u==r['u']),99)
    r['gapn']=r['gap']/100; r['lhp']=np.log(max(r['hp'],1e-4))
nb=len(set((r['v'],r['k']) for r in T)); Y=[r for r in T if r['y']]
print(f'rating {RT}: boards {nb}, candidate rows {len(T)}, discussed tries {len(Y)}, videos {len(set(r["v"] for r in T))}')
def P(f): a=[r for r in T if f(r)]; return '%.1f%% (n=%d)'%(100*sum(r['y'] for r in a)/max(1,len(a)),len(a))
print('discussion rate by human rank: top',P(lambda r:r['hrank']==0),'| 2nd',P(lambda r:r['hrank']==1),'| 3rd',P(lambda r:r['hrank']==2),'| 4th+',P(lambda r:r['hrank']>=3))
print('by human probability: >=30%',P(lambda r:r['hp']>=.3),'| 10-30%',P(lambda r:.1<=r['hp']<.3),'| <10%',P(lambda r:r['hp']<.1))
print('share of his discussed tries that are: top human %.1f%%, top-3 human %.1f%%, hp>=10%% %.1f%% (n=%d)'%(100*np.mean([r['hrank']==0 for r in Y]),100*np.mean([r['hrank']<3 for r in Y]),100*np.mean([r['hp']>=.1 for r in Y]),len(Y)))
U=[r for r in Y if not (r['played'] or r['isBest'] or r['cap'] or r['chk'] or r['hits'])]
print('UNEXPLAINED discussed tries (not played/best/capture/check/attack): %d of %d = %.1f%%'%(len(U),len(Y),100*len(U)/len(Y)))
print('  of those: top human %.1f%%, top-3 human %.1f%%, hp>=10%% %.1f%%, hp>=30%% %.1f%%'%tuple(100*np.mean([f(r) for r in U]) for f in (lambda r:r['hrank']==0,lambda r:r['hrank']<3,lambda r:r['hp']>=.1,lambda r:r['hp']>=.3)))
# baseline: the same share among NOT-discussed candidates with none of those features (is the human feature telling them apart?)
N=[r for r in T if not r['y'] and not (r['played'] or r['isBest'] or r['cap'] or r['chk'] or r['hits'])]
print('  same test on the %d NOT-discussed plain candidates: top human %.1f%%, top-3 %.1f%%, hp>=10%% %.1f%%'%(len(N),100*np.mean([r['hrank']==0 for r in N]),100*np.mean([r['hrank']<3 for r in N]),100*np.mean([r['hp']>=.1 for r in N])))
base=['isBest','inTop','played','cap','chk','hits','pop','gapn']
def fit(feats,name):
    X=np.array([[r[f] for f in feats] for r in T]); y=np.array([r['y'] for r in T]); vids=np.array([r['v'] for r in T])
    aucs=[];top1=[]
    for v in sorted(set(vids)):
        tr=vids!=v; te=~tr
        if y[te].sum()==0 or y[te].sum()==te.sum(): continue
        m=LogisticRegression(max_iter=2000).fit(X[tr],y[tr]); p=m.predict_proba(X[te])[:,1]; aucs.append(roc_auc_score(y[te],p))
        byb=collections.defaultdict(list)
        for r,pp in zip([r for r,t in zip(T,te) if t],p): byb[r['k']].append((pp,r['y']))
        for l in byb.values(): top1.append(max(l)[1])
    m=LogisticRegression(max_iter=2000).fit(X,y)
    print(f'{name}: leave-one-video-out AUC {np.mean(aucs):.3f} (videos {len(aucs)}); top pick is a move he discusses on {100*np.mean(top1):.1f}% of boards (n={len(top1)}); weights',{f:round(float(w),2) for f,w in zip(feats,m.coef_[0])})
fit(base,'BASE          ')
fit(base+['hp','lhp'],'BASE + HUMAN  ')
fit(['hp','lhp'],'HUMAN ALONE   ')
# the played move is known only after the fact: without it
fit([f for f in base if f!='played'],'BASE no played')
fit([f for f in base if f!='played']+['hp','lhp'],'no played+HUMAN')
