"""Stockfish d18 multipv 3 on every record board (and the named move priced when not in the top 3).
Usage: python3 eng18.py MAP OUT.jsonl  (resumable; one engine process, 1 thread)"""
import json,sys,chess,chess.engine
M=json.load(open(sys.argv[1]))['records']; out=sys.argv[2]
try: done={json.loads(l)['key'] for l in open(out)}
except FileNotFoundError: done=set()
jobs=[]
for r in M:
    b=r['board']
    if not b.get('fen'): continue
    k=b['fen']+'|'+(b.get('move') or '')
    if k not in done and k not in [j for j in jobs]: jobs.append(k)
E=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish'); E.configure({'Hash':256,'Threads':1})
f=open(out,'a')
def sc(s): 
    w=s.white()
    return f"#{w.mate()}" if w.is_mate() else f"{w.score()/100:+.2f}"
for n,k in enumerate(jobs):
    fen,mv=k.split('|'); b=chess.Board(fen)
    inf=E.analyse(b,chess.engine.Limit(depth=18),multipv=3)
    top=[(b.san(i['pv'][0]),sc(i['score']),b.variation_san(i['pv'][:6])) for i in inf if i.get('pv')]
    rec={'key':k,'fen':fen,'move':mv,'top':top}
    if mv:
        try:
            m=b.parse_san(mv.rstrip('+#'))
            if b.san(m) not in [t[0] for t in top]:
                b2=b.copy(); b2.push(m)
                if b2.is_game_over(): rec['moveScore']='mate' if b2.is_checkmate() else '0.00'
                else:
                    i=E.analyse(b2,chess.engine.Limit(depth=18)); rec['moveScore']=sc(i['score']); rec['moveReply']=b2.variation_san(i['pv'][:4]) if i.get('pv') else ''
        except Exception as e: rec['err']=repr(e)
    f.write(json.dumps(rec)+'\n'); f.flush()
    print(n+1,len(jobs),flush=True)
E.quit()
