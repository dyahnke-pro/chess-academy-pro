"""Checks that every record of a map has a section that matches the video's boundaries, and that the counts agree."""
import json,sys
sys.path.insert(0,__file__.rsplit('/',1)[0])
from sections import B,section
v,path=sys.argv[1],sys.argv[2]
d=json.load(open(path)); bad=[]
for r in d['records']:
    if r.get('section') not in ('play','review'): bad.append((r['id'],'no section'))
    elif r['section']!=section(v,r['t']): bad.append((r['id'],'section does not match the boundary'))
    elif r['section']=='review' and (r.get('evidence') or '').startswith('live game'): bad.append((r['id'],'review record whose evidence says live game'))
    elif r['section']=='play' and (r.get('evidence') or '').startswith('post-game review'): bad.append((r['id'],'play record whose evidence says post-game review'))
n={s:sum(1 for r in d['records'] if r['section']==s) for s in ('play','review')}
if {k:v_['records'] for k,v_ in d['counts']['bySection'].items()}!=n: bad.append((-1,'counts.bySection wrong'))
print(v,'records',len(d['records']),n,'FAILURES',len(bad)); [print('  ',b) for b in bad]
