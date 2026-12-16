import json,re,glob
from lib import G
FEN2PLY={m['fen'].split(' ')[0]+' '+m['fen'].split(' ')[1]:m['ply'] for m in G}
ents=[]
for f in sorted(glob.glob('/home/claude/haiku/in/1671V8LrEwk/c*.txt')):
    for b in open(f).read().split('\n\n'):
        m=re.match(r'\[(TARGET|context) i=(\d+) t=([\d.]+)\](.*)',b); fm=re.search(r'FEN: (\S+ \S)',b); s=re.search(r'He says: "(.*)"',b,re.S)
        if m:
            ents.append((float(m.group(3)),int(m.group(2)),FEN2PLY.get(fm.group(1),'?') if fm else '?',f[-8:-4],(s.group(1) if s else ''),m.group(4).strip()))
d={}
for e in ents: d.setdefault(e[1],e)
ents=sorted(d.values(),key=lambda x:x[1])
json.dump(ents,open('ents.json','w'))
for t,i,p,c,s,mv in ents: print(f'[{c} i={i} t={t} ply={p} {mv}] {s}')
