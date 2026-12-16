import json
from lib import G
g=json.load(open('/home/claude/wt-b1/data/danya-gold-r4/358seoKegqA.json'))['ideas']
F={m['fen']:m['ply'] for m in G}
for k,i in enumerate(g):
    gp=F.get(i.get('fen'),'L' if i.get('fen') else '-')
    print(f"#{k} t={i['t']} {i['chunk']} {i['register'][0]} {i['kind']}/{i['about']} gb={i.get('boardKind')}:{gp}:{i.get('boardCheck')} line={i.get('boardLine') or ''} | {i['idea']}")
