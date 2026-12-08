import json,glob,re,sys,chess,collections
sys.path.insert(0,'/home/claude/goldcheck')
def key(f): return ' '.join(f.split()[:4])
TOK=re.compile(r"(?:\.\.\.|…)?(?<![\w-])(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|[a-h]x[a-h][1-8](?:=[QRBN])?[+#]?|[a-h][1-8](?:=[QRBN])?[+#])|(?:\.\.\.|…)([a-h][1-8])\b")
def toks(s): return [ (a or b).rstrip('+#') for a,b in TOK.findall(s)]
def P(b,m):
    try: return b.parse_san(m)
    except Exception: return None
def chain(b,ts):
    """play tokens in order; a token may be for either side (one free gap move allowed per token by flipping turn)."""
    b=b.copy(); n=0
    for t in ts:
        mv=P(b,t)
        if not mv:
            c=b.copy(); c.turn=not c.turn; c.ep_square=None; mv=P(c,t)
            if not mv: return n
            b=c
        b.push(mv); n+=1
    return n
out=collections.defaultdict(list); cnt=collections.Counter()
for p in sorted(glob.glob(sys.argv[1]+'/*.json')):
    v=p.split('/')[-1][:-5]; d=json.load(open(p))
    try: games={g['gameId']:g for g in json.load(open(f'/tmp/bank-boards/{v}.json'))['games']}
    except Exception: games={}
    for n,i in enumerate(d['ideas']):
        tag=f'{v[:4]}#{n}'; ts=(i.get('moves') or toks(i.get('idea','')))
        if not ts: continue
        b=chess.Board(i['fen'])
        g=games.get(i.get('boardGame')); ply=None; gs=[]
        if g:
            mv=g['moves']
            for k,x in enumerate(mv):
                if key(x['fen'])==key(i['fen']): ply=k; break
            for k in range(1,len(mv)):
                a=chess.Board(mv[k-1]['fen'])
                m=next((m for m in a.legal_moves if key((lambda c:(c.push(m),c.fen())[1])(a.copy()))==key(mv[k]['fen'])),None)
                gs.append((k, a.san(m) if m else None, mv[k-1]['fen']))
        starts=[('board',b)]
        if ply:
            starts.append(('board-before',chess.Board(g['moves'][ply-1]['fen'])))
        for m in list(b.legal_moves):
            c=b.copy(); c.push(m); starts.append(('after-reply',c))
        best=('',0)
        for nm,s in starts:
            k=chain(s,ts)
            if k>best[1]: best=(nm,k)
            if k==len(ts): break
        rest=ts[best[1]:]
        # leftovers: named from the game within 20 plies?
        left=[]
        for t in rest:
            hit=[k for k,s,_ in gs if s and s.rstrip('+#')==t and (ply is None or abs(k-ply)<=20)]
            # or a fresh chain start at any game board within 20 plies
            if not hit:
                near=[f for k,_,f in gs if ply is not None and abs(k-ply)<=20]
                if any(chain(chess.Board(f),[t])==1 for f in near): hit=['near']
            if not hit: left.append(t)
        cnt['full' if not rest else ('history' if not left else 'flag')]+=1
        if left: out['flag'].append(f'{tag} [{i.get("boardKind")}/{i.get("about")}] {left} | {i["idea"][:95]}')
print(dict(cnt))
for x in out['flag']: print(' ',x)
