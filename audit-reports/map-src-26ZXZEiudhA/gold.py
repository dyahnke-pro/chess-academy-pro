import json
from lib import G
g=json.load(open('/home/claude/wt-map5/data/danya-gold-transcript/26ZXZEiudhA.json'))['ideas']
F={m['fen']:m['ply'] for m in G}
for k,i in enumerate(g):
    gp=F.get(i.get('fen'),'L' if i.get('fen') else '-')
    extra={x:i[x] for x in i if x not in('t','fen','noteId','idea','kind','about','computedBy','ourLineSaid','register','tOld','tSource','fenWas','fenSource','screenCheck','san')}
    print(f"#{k} t={i['t']} {i['register'][0]} {i['kind']}/{i['about']} p={gp} sc={i.get('screenCheck')} san={i.get('san')} {extra if extra else ''} | {i['idea']}")
