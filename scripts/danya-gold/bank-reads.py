import json,glob,os,sys,chess,chess.engine
shard,nsh=(int(x) for x in (sys.argv[1] if len(sys.argv)>1 else '0/1').split('/'))
out='/tmp/bankreads/reads.jsonl' if nsh==1 else f'/tmp/bankreads/reads-{shard}.jsonl'
done=set()
for fp in glob.glob('/tmp/bankreads/reads*.jsonl'):
  for l in open(fp):
    try: done.add(json.loads(l)['fen'])
    except: pass
fens=[]
seen=set(done)
for f in sorted(glob.glob('/tmp/bank/*.json')):
  try: d=json.load(open(f))
  except: continue
  for m in d.get('moves',[]):
    fen=m.get('fen')
    if not fen: continue
    try: b=chess.Board(fen)
    except: continue
    k=b.fen()
    if k in seen or b.is_game_over(): continue
    seen.add(k); fens.append(k)
fens=fens[shard::nsh]
print('todo',len(fens),'done',len(done),flush=True)
e=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish'); e.configure({'Threads':1,'Hash':64})
with open(out,'a') as o:
  for i,fen in enumerate(fens):
    b=chess.Board(fen)
    try: infos=e.analyse(b,chess.engine.Limit(depth=14),multipv=5)
    except Exception as ex: print('err',ex,flush=True); continue
    lines=[{'uci':[m.uci() for m in x['pv'][:12]],'cp':x['score'].white().score(mate_score=100000),'mate':x['score'].white().mate()} for x in infos if x.get('pv')]
    o.write(json.dumps({'fen':fen,'depth':14,'lines':lines})+'\n'); o.flush()
    if i%100==0: print('progress',i,len(fens),flush=True)
e.quit()
