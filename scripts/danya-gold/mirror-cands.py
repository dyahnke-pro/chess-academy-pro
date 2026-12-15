# For each of his ideas on a game board: the coach's computed sentences on that move that could carry it.
import json,re,sys,collections
V=sys.argv[1]; lo=int(sys.argv[2]); hi=int(sys.argv[3]); TOP=int(sys.argv[4]) if len(sys.argv)>4 else 8
R='/home/claude/wt-r1/'
rows={r['ply']:r for r in map(json.loads,open(R+f'audit-reports/mirror/walk-{V}.jsonl'))}
import glob
gold=json.load(open(glob.glob(R+f'data/danya-gold-r*/{V}.json')[0]))['ideas']
PN={'knight':'N','bishop':'B','rook':'R','queen':'Q','king':'K','pawn':'P'}
def toks(s): return set(re.findall(r"[a-h][1-8]|O-O(?:-O)?|\b(?:knight|bishop|rook|queen|king|pawn|pin|fork|check|castle|trade|exchange|sacrifice|centre|center|develop|file|diagonal|weak|attack|defend|plan|break|structure|endgame|passed|mate)\w*", s.lower()))|set(re.findall(r"\b[NBRQK]?[a-h]?x?[a-h][1-8]\b", s))
def pool(p):
    out={}
    for q in (p,p+1):
        r=rows.get(q)
        if not r: continue
        for src in ('said','all','held'):
            for x in r[src]:
                if x['computer']=='moveThoughtFacts': continue
                out.setdefault(x['text'],(q,x['computer'],src if src!='held' else 'held:'+x.get('why','')))
    return out
ideas=[(i,it) for i,it in enumerate(gold) if it.get('boardKind')=='game' and it.get('boardPly') is not None and lo<=it['boardPly']<=hi]
ideas.sort(key=lambda x:(x[1]['boardPly'],x[1]['t']))
for i,it in ideas:
    p=it['boardPly']; P=pool(p); ti=toks(it['idea']+' '+' '.join(it.get('moves') or [])+' '+' '.join(it.get('squares') or []))
    sc=sorted(((len(ti&toks(t)),t,m) for t,m in P.items()),key=lambda x:-x[0])[:TOP]
    r0=rows.get(p); r1=rows.get(p+1)
    print(f"\n#{i} ply{p} (after {r0['san'] if r0 else 'start'}; next {r1['san'] if r1 else '-'}) t={int(it['t'])} [{it['kind']}/{it['about']}] moves={it.get('moves')}\n  HIS: {it['idea']}")
    for s,t,m in sc:
        if s>0: print(f"   ({s}) p{m[0]} {m[1]} [{m[2]}] {t[:300]}")
