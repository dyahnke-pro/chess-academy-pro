# THE FOLLOW-UP-FIRST READS (work-b29): the move-order computer (`moveOrder`)
# compares the move played with the mover's next move played FIRST. The app
# reads that board where an engine is at hand (`engineComputers`); the bench's
# facts reader (`src/test/danyaFactsOn.ts`) looks it up in the bench reads, so
# every (board, move) pair needs the read of: board + (the engine's line after
# the move)[1]. This adds the missing ones (depth 12, MultiPV 5, White-relative,
# the same shape as the bench reads), resumable, one line per read.
# Usage: python3 -I followfirst-reads.py <bench dir> <pairs.json …>
#   a pairs file is a grade-jobs file ([{pairs: [[fen, san], …]}]) or a list of
#   {fen, readFen?, san}.
import json, sys, os, chess, chess.engine
key = lambda f: ' '.join(f.split()[:4])
D = sys.argv[1]; RP = os.path.join(D, 'reads.jsonl')
have = {}
for l in open(RP):
    try: r = json.loads(l); have[key(r['fen'])] = r
    except Exception: pass
pairs = []
for f in sys.argv[2:]:
    for j in json.load(open(f)):
        if 'pairs' in j: pairs += [tuple(p) for p in j['pairs']]
        elif j.get('san'): pairs.append((j.get('readFen') or j['fen'], j['san']))
e = chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish')
def read(fen, out):
    b = chess.Board(fen)
    if b.is_game_over(): return None
    lines = []
    for info in e.analyse(b, chess.engine.Limit(depth=12), multipv=5):
        pv = info.get('pv') or []
        if pv: sc = info['score'].white(); lines.append({'uci': [m.uci() for m in pv], 'cp': sc.score(), 'mate': sc.mate()})
    r = {'fen': fen, 'depth': 12, 'lines': lines}; out.write(json.dumps(r) + '\n'); out.flush(); have[key(fen)] = r; return r
added = 0
with open(RP, 'a') as out:
    for n, (f, s) in enumerate(dict.fromkeys(pairs)):
        try:
            b = chess.Board(f); b.push_san(s)
        except Exception: continue
        a = have.get(key(b.fen())) or read(b.fen(), out)
        if not a or not a['lines'] or len(a['lines'][0]['uci']) < 2: continue
        try:
            c = chess.Board(f); m = chess.Move.from_uci(a['lines'][0]['uci'][1])
            if m not in c.legal_moves: continue
            c.push(m)
        except Exception: continue
        if key(c.fen()) not in have: read(c.fen(), out); added += 1
        # the other top lines' follow-ups, first
        for ln in a['lines'][0:4]:
            for k in (1, 3):
                if len(ln['uci']) <= k: continue
                try:
                    d = chess.Board(f); m3 = chess.Move.from_uci(ln['uci'][k])
                    if m3 in d.legal_moves:
                        d.push(m3)
                        if key(d.fen()) not in have: read(d.fen(), out); added += 1
                except Exception: pass
        # the board ahead: best move X, then the mover's follow-up Y (pv[2]) first
        pv = a['lines'][0]['uci']
        if len(pv) >= 3:
            try:
                d = chess.Board(b.fen()); m2 = chess.Move.from_uci(pv[2])
                if m2 in d.legal_moves:
                    d.push(m2)
                    if key(d.fen()) not in have: read(d.fen(), out); added += 1
            except Exception: pass
        if n % 100 == 0: print('pairs', n, 'added', added, flush=True)
e.quit()
print('done, added', added)
