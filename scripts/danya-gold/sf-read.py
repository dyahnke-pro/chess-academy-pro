"""One local Stockfish read, printed as JSON: [{u, cp, mate}] by MultiPV rank (side-to-move view).
usage: python3 sf-read.py <fen> <depth> [searchmoves,comma,sep] [multipv]"""
import subprocess, sys, json
fen, depth = sys.argv[1], int(sys.argv[2])
moves = sys.argv[3].split(',') if len(sys.argv) > 3 and sys.argv[3] else None
mpv = int(sys.argv[4]) if len(sys.argv) > 4 else 1
p = subprocess.Popen(['/usr/games/stockfish'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
p.stdin.write(f"setoption name Threads value 1\nsetoption name Hash value 64\nsetoption name MultiPV value {mpv}\nposition fen {fen}\ngo depth {depth}" + (" searchmoves " + " ".join(moves) if moves else "") + "\n"); p.stdin.flush()
best = {}
for line in p.stdout:
    t = line.split()
    if t and t[0] == 'info' and 'pv' in t and 'depth' in t and t[t.index('depth') + 1] == str(depth):
        mp = int(t[t.index('multipv') + 1]) if 'multipv' in t else 1
        si = t.index('score')
        best[mp] = {'u': t[t.index('pv') + 1], 'cp': int(t[si + 2]) if t[si + 1] == 'cp' else None, 'mate': int(t[si + 2]) if t[si + 1] == 'mate' else None}
    if line.startswith('bestmove'): break
p.stdin.write('quit\n'); p.stdin.flush(); p.wait()
print(json.dumps([best[k] for k in sorted(best)]))
