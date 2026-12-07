import json,re,sys,os
def said_of(v,c,i):
    txt=open(f'in/{v}/{c}.txt').read()
    for blk in txt.split('\n\n['):
        if re.match(rf'\[?TARGET i={i} ',blk):
            m=re.search(r'He says: "(.*)"\s*$',blk,re.S); return m.group(1) if m else ''
    return ''
for v in [a for a in sys.argv[1:] if a != "--"]:
    for f in sorted(os.listdir(f'out/{v}')):
        if not f.endswith('.check.json'): continue
        c=f[:-11]; ch=json.load(open(f'out/{v}/{f}')); out=json.load(open(f'out/{v}/{c}.json'))
        ideas={int(m['i']):m.get('ideas') or [] for m in out.get('moments',[])}
        for x in ch.get('false',[]):
            i=int(x['i']); k=x.get('k'); idea=ideas.get(i,[])
            t=idea[k]['text'] if isinstance(k,int) and k<len(idea) else '?'
            print(f"F {v} {c} i={i} k={k} | {t}\n   why: {x.get('why')} | fix: {x.get('fix')}\n   said: {said_of(v,c,i)[:260]}")
        for x in ch.get('missed',[]):
            i=int(x['i']); print(f"M {v} {c} i={i} | {x['idea'].get('text')}\n   said: {said_of(v,c,i)[:260]}")
