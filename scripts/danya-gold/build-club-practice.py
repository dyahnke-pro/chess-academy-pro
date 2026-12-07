# CLUB PRACTICE DATA (habitMoments 'club-practice'): what club players
# (Lichess, 1600-2000, blitz/rapid/classical) play from a board and how each
# move scores, fetched through the app's own explorer proxy. Resumable: boards
# already in the file are skipped; one request a second.
#   python3 scripts/danya-gold/build-club-practice.py boards.txt   (one FEN a line)
# Writes src/data/club-practice.json: { "<fen 4 fields>": { "t": [w, d, b], "m": [[san, w, d, b], ...] } }
import json, os, sys, time, urllib.request, urllib.parse
OUT = 'src/data/club-practice.json'
API = 'https://chess-academy-pro.vercel.app/api/lichess-explorer?'
data = json.load(open(OUT)) if os.path.exists(OUT) else {}
k4 = lambda f: ' '.join(f.split()[:4])
fens = [l.strip() for l in open(sys.argv[1]) if l.strip()]
todo = [f for f in dict.fromkeys(fens) if k4(f) not in data]
print('todo', len(todo), 'have', len(data), flush=True)
for n, fen in enumerate(todo):
  u = API + urllib.parse.urlencode({'source': 'lichess', 'fen': fen, 'ratings': '1600,1800,2000', 'speeds': 'blitz,rapid,classical', 'moves': '8', 'topGames': '0', 'recentGames': '0'})
  for attempt in range(4):
    try:
      r = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'chess-coach-data-builder'}), timeout=30))
      break
    except Exception as e:
      print('retry', attempt, e, flush=True); time.sleep(5 * (attempt + 1)); r = None
  if r is None: continue
  data[k4(fen)] = {'t': [r['white'], r['draws'], r['black']], 'm': [[m['san'], m['white'], m['draws'], m['black']] for m in r.get('moves', [])]}
  if n % 20 == 0:
    json.dump(dict(sorted(data.items())), open(OUT, 'w'), separators=(',', ':'))
    print('progress', n, len(todo), flush=True)
  time.sleep(1)
json.dump(dict(sorted(data.items())), open(OUT, 'w'), separators=(',', ':'))
print('done', len(data), flush=True)
