# The opening CHARACTER table (habitMoments 'opening-character'): every curated
# opening's stated style (repertoire, gambits, anti-openings, pro repertoires),
# folded to a few classes, keyed by the board where the opening first stands
# apart from every curated opening of another character. Derived from curated
# data only (G3): no style is typed here.
#   python3 scripts/danya-gold/build-opening-character.py > src/data/opening-character.json
import json, re, chess
SRC = ['src/data/repertoire.json', 'src/data/gambits.json', 'src/data/anti-openings.json', 'src/data/pro-repertoires.json']
CLASS = {  # a style word -> its class (words not listed carry no class)
  'solid': 'solid', 'reliable': 'solid', 'safe': 'solid', 'sound': 'solid',
  'positional': 'positional', 'strategic': 'positional', 'classical': 'positional', 'structural': 'positional', 'system': 'positional',
  'aggressive': 'attacking', 'attacking': 'attacking', 'sharp': 'attacking', 'tactical': 'attacking', 'gambit': 'attacking', 'romantic': 'attacking',
  'dynamic': 'dynamic', 'counter-attacking': 'dynamic', 'counterattacking': 'dynamic', 'unbalanced': 'dynamic', 'complex': 'dynamic', 'provocative': 'dynamic',
}
def key4(fen): return ' '.join(fen.split()[:4])
def classes(style):
  out = []
  for w in re.split(r'[,/]\s*|\s+', (style or '').lower()):
    c = CLASS.get(w.strip())
    if c and c not in out: out.append(c)
  return out
entries = []
for fn in SRC:
  r = json.load(open(fn)); L = r if isinstance(r, list) else r['openings']
  for e in L:
    cs = classes(e.get('style'))
    if not cs or not e.get('pgn'): continue
    b = chess.Board(); path = []
    try:
      for s in e['pgn'].split():
        if re.match(r'^\d+\.', s): continue
        b.push_san(s); path.append(key4(b.fen()))
    except Exception: pass
    name = re.sub(r'^Anti-[^:]+:\s*', '', e['name']).replace(' vs Caro-Kann', '').strip()
    entries.append({'name': name, 'classes': cs, 'path': path, 'src': fn, 'side': {'white': 'w', 'black': 'b'}.get((e.get('color') or '').lower())})
CONFLICT = {('attacking', 'solid'), ('attacking', 'positional'), ('dynamic', 'solid')}
def clash(a, b): return (a, b) in CONFLICT or (b, a) in CONFLICT
# The board's name is the opening database's (the deepest named board on the
# way to it), never a curated title that may be a later sub-line.
LICHESS = {}
for o in sorted(json.load(open('src/data/openings-lichess.json')), key=lambda o: len(o['pgn'].split())):
  b = chess.Board()
  try:
    for s_ in o['pgn'].split():
      if re.match(r'^\d+\.', s_): continue
      b.push_san(s_)
  except Exception: continue
  LICHESS[key4(b.fen())] = o['name']
table = {}
for e in entries:
  for k, board in enumerate(e['path']):
    if k < 2 or k > 11: continue
    here = [o for o in entries if board in o['path']]
    leads = [o['classes'][0] for o in here]
    if any(clash(a, b) for a in leads for b in leads): continue
    if board in table: break
    count = {}
    for o in here:
      for c in o['classes']: count[c] = count.get(c, 0) + 1
    top = sorted(count, key=lambda c: -count[c])
    keep = []
    for c in top:
      if not any(clash(c, x) for x in keep): keep.append(c)
    name = LICHESS.get(board)
    if not name: continue
    # The players' name where the database's is not it (openingAnnouncement
    # COMMON_PART): the Maróczy of the Caro-Kann is the Fantasy Variation.
    name = name.replace('Caro-Kann Defense: Maróczy Variation', 'Caro-Kann Defense: Fantasy Variation')
    # Whose opening it is: the side the curated entries through here are for.
    sides = [o['side'] for o in here if o['side']]
    side = max(set(sides), key=sides.count) if sides and sides.count(max(set(sides), key=sides.count)) * 2 > len(sides) else None
    table[board] = {'name': name, 'classes': keep, 'ply': k + 1, 'side': side}
    break
# THE OPENINGS HE CHARACTERIZES THAT NO CURATED STYLE REACHES (Danya gold
# r6, games 26-30: the Danish, the Blackmar, the Smith-Morra at 2.d4, the
# Glek, the Alekhine at 1...Nf6). Their board is the OPENING DATABASE's own
# position for the name (G3: the moves come from openings-lichess.json, never
# typed here); the classes and the gist are what the opening gives and plays
# for, in our words. A gist rides on a curated entry already on that board.
EXTRA = [
  {'name': 'Danish Gambit', 'classes': ['attacking'], 'side': 'w',
   'gist': 'White gives up pawns for a lead in development and two bishops aimed at the king, and many players struggle to meet it over the board'},
  {'name': 'Blackmar-Diemer Gambit', 'classes': ['attacking'], 'side': 'w',
   'gist': 'White gives a pawn to open the f-file and get the pieces out fast, playing for a direct attack on the king'},
  {'name': 'Sicilian Defense: Smith-Morra Gambit', 'classes': ['attacking'], 'side': 'w',
   'gist': 'White offers a pawn against the Sicilian for fast development and open lines, a choice for players who want sharp, tactical games'},
  {'name': 'Four Knights Game: Glek System', 'classes': ['positional'], 'side': 'w',
   'gist': 'White fianchettoes the bishop and keeps the centre closed, and when Black is slow to react the game can be over quickly'},
  {'name': 'Alekhine Defense', 'classes': ['dynamic'], 'side': 'b',
   'gist': 'Black lets White build a big pawn centre to attack it later, so Black must be at home in cramped positions and know the theory well'},
]
for x in EXTRA:
  cands = [o for o in json.load(open('src/data/openings-lichess.json')) if o['name'] == x['name']]
  cands.sort(key=lambda o: len(o['pgn'].split()))
  if not cands: raise SystemExit('no database line for ' + x['name'])
  o = cands[0]  # the shortest line under the name: where the opening first stands
  b = chess.Board(); n = 0
  for s_ in o['pgn'].split():
    if re.match(r'^\d+\.', s_): continue
    b.push_san(s_); n += 1
  k = key4(b.fen())
  if k in table: table[k]['gist'] = x['gist']
  else: table[k] = {'name': x['name'], 'classes': x['classes'], 'ply': n, 'side': x['side'], 'gist': x['gist']}
print(json.dumps(dict(sorted(table.items())), indent=0, ensure_ascii=False))
