import json
from lib import at,sf,close
N7='cxd4 Bd3 Nc6 O-O'.split()
Q=[('b11 B',11,[],3),('b7 N7',7,N7,4),('b7 N7 f6',7,N7+['f6'],3),('b139',7,N7+'Bc5 Nbd2 Nge7 Nb3 Bb6 Re1 Ng6 Bxg6 hxg6 h3'.split(),5),('b34',34,[],3)]
out=open('eng1.jsonl','a')
for n,p,l,k in Q:
    b=at(p,l); r=sf(b,18,k); out.write(json.dumps({'name':n,'ply':p,'line':' '.join(l),'fen':b.fen(),'pv':r})+'\n'); out.flush()
    print(n,b.fen()); [print('   ',a,c[:70]) for a,c in r]
close()
