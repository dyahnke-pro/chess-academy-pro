# Writes the decider's parity fixture: fact views (OUR fields, no text) + the board + the score the
# trainer's own features give with a weights file. danyaDecider.test.ts must reproduce every score.
import json,sys,math,importlib.util
spec=importlib.util.spec_from_file_location('t',sys.argv[0].replace('parity-fixture.py','features.py'));F=importlib.util.module_from_spec(spec);spec.loader.exec_module(F)
W=json.load(open(sys.argv[1]));out=[]
for line in open(sys.argv[2]):
  x=json.loads(line);board=F.board_of(x)
  facts=sorted(x['facts'],key=lambda f:-float(f['sv'] or 0))[:12]
  views=[F.view(f) for f in facts]
  ranked=F.ranks(views)
  for v,r in zip(views,ranked):
    z=W['bias']+sum(W['w'].get(k,0)*val for k,val in F.feats(v,board,r).items())
  out.append({'board':board,'facts':views,'scores':[1/(1+math.exp(-(W['bias']+sum(W['w'].get(k,0)*val for k,val in F.feats(v,board,r).items())))) for v,r in zip(views,ranked)]})
  if len(out)>=int(sys.argv[4]): break
json.dump({'weights':W,'rows':out},open(sys.argv[3],'w'),indent=0)
print('rows',len(out))
