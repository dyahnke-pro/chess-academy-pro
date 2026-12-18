# THE ONE FEATURE DEFINITION on the trainer's side. Mirrors src/services/danyaDecider.ts.
import re,chess
UCI=re.compile(r'^[a-h][1-8][a-h][1-8][qrbn]?$')
def view(f):
  return {'source':f['source'],'computer':str(f['computer']),'idea':f['idea'],'step':str(f['step']),'claims':list(f['claims']),
          'weight':float(f['weight']),'sv':float(f['sv'] or 0),'proof':str(f['proof']),'restates':bool(f['restates'])}
def ply_of(fen):
  p=fen.split(' ');return 2*(int(p[5])-1)+(1 if p[1]=='b' else 0)+1
def board_of(x):
  return {'played':chess.Board(x['fenBefore']).parse_san(x['san']).uci(),'ply':ply_of(x['fenBefore']),'own':bool(x['own'])}
def fmove(v):
  for c in v['claims']:
    p=c.split(':')
    if len(p)>1 and UCI.match(p[1]): return p[1],p[0]
  return None,(v['claims'][0].split(':')[0] if v['claims'] else 'none')
def phase(ply): return 'open' if ply<=24 else 'mid' if ply<=60 else 'end'
def ranks(views):
  order=sorted(range(len(views)),key=lambda i:(-views[i]['sv'],i));r=[0]*len(views)
  for k,i in enumerate(order): r[i]=k
  return r
def feats(v,b,rank):
  m,fam=fmove(v);role='none' if not m else 'played' if m==b['played'] else 'other';ph=phase(b['ply'])
  return {'src='+v['source']:1,'comp='+v['computer']:1,'idea='+v['idea']:1,'step='+v['step']:1,'pre='+fam:1,'role='+role:1,
          'ph='+ph:1,'own='+('True' if b['own'] else 'False'):1,'proof='+v['proof']:1,'w':v['weight']/100,'sv':min(v['sv'],3000)/3000,
          'rank':min(rank,20)/20,'restates':1 if v['restates'] else 0,'role*idea='+role+'/'+v['idea']:1,'ph*idea='+ph+'/'+v['idea']:1}
