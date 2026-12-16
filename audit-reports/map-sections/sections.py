"""Adds section ('play' | 'review') to every record of a map. play = said while a game is being played
(from before the first move to the game's last move); review = said after a game has ended (the post-game review,
and talk between games about the finished game). Boundaries (video seconds) are fixed per video from the gold file's
gameEndsAt / secondGameEndsAt, the bank's last-move second, and his words around it (see the summaries)."""
import json,sys
# per video: list of (start, end, game) play windows; everything else is review of the preceding game
B={
 'FRuDd_oXz4':[(0,1178.5,0)],
 '6si_sctYAS0':[(0,915.0,0)],
 '1671V8LrEwk':[(0,898.0,0)],
 '26ZXZEiudhA':[(0,535.0,0),(970.0,1553.0,1)],
 '358seoKegqA':[(0,2017.6,0)],
 'PmStO-m1Eu4':[(0,2175.0,0)],
 'J4WzTSR3hmo':[(0,1407.0,0)],
}
def section(v,t):
    for a,b,g in B[v]:
        if a<=t<=b: return 'play'
    return 'review'
if __name__=='__main__':
    v,path=sys.argv[1],sys.argv[2]
    d=json.load(open(path))
    for r in d['records']:
        r['section']=section(v,r['t'])
        if len(B[v])>1:   # several games: say which game each section belongs to
            g=0
            for a,b,gi in B[v]:
                if r['t']>=a: g=gi
            r['sectionGame']=g
        ev=r.get('evidence') or ''
        if r['section']=='review' and ev.startswith('live game'):
            r['evidence']='post-game review (said after the game ended)'+ev[len('live game'):]
    c={'play':0,'review':0}; cm={}
    for r in d['records']:
        c[r['section']]+=1; k=(r['section'],r['status']); cm[k]=cm.get(k,0)+1
    d['counts']['bySection']={s:{'records':c[s],'mapped':cm.get((s,'mapped'),0),'setAside':cm.get((s,'set-aside'),0),'unmapped':cm.get((s,'unmapped'),0)} for s in ('play','review')}
    d.setdefault('how',{})['section']='section: play = said while the game is being played, review = said after the game ended (post-game review, and talk about the finished game); boundaries per video in audit-reports/map-sections/sections.py and the summary'
    json.dump(d,open(path,'w'),indent=1,ensure_ascii=False)
    print(v,d['counts']['bySection'])
