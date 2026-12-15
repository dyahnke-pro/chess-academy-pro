import json,re,glob,sys
words=lambda s: re.findall(r"[a-z0-9']+",s.lower())
src=' '.join(open(f).read() for f in glob.glob('/home/claude/mirror-src/-FRuDd_oXz4/chunks/c0*.txt'))
sw=words(src); grams=set(tuple(sw[k:k+6]) for k in range(len(sw)-5))
def runs(txt):
    w=words(txt); hit=[False]*len(w)
    for k in range(len(w)-5):
        if tuple(w[k:k+6]) in grams:
            for j in range(k,k+6): hit[j]=True
    out=[];cur=[]
    for a,h in zip(w,hit):
        if h: cur.append(a)
        elif cur: out.append(' '.join(cur)); cur=[]
    if cur: out.append(' '.join(cur))
    return out
if __name__=='__main__':
    m=json.load(open(sys.argv[1]))
    n=0
    for r in m['records']:
        for fld in ('gist','evidence','reason','wouldSettle','why'):
            for x in runs(r.get(fld) or ''): n+=1; print(r['id'],fld,'|',x)
        if r.get('humanLine'):
            for x in runs(r['humanLine']['gist']): n+=1; print(r['id'],'hl','|',x)
    print('hits',n)
