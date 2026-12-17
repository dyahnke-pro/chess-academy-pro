"""WHERE HE SAID EACH IDEA (builder 27, David 2026-12-16): the boards of every keyed idea of a mirrored video,
read the same way by the key builder (mirror-key-entries.py) and the measures (key-measure.py,
section-score.py). A board is a position key (pieces, side, castling — never a ply number, so a
transposition counts). `after`: the board a move lands on (his game move, the last move of a line board);
`at`: the board he reads, where the move is chosen (the move under discussion is played from it, or the
walk's previous move arrives at it — Review says the other side's choices on the board before their move). None: the idea has no board at all (said wherever its computer says it).
Mirrors `src/services/mirrorKey.ts` (`MirrorBoard`, `mirrorBoardKey`, `onBoard`)."""
import json, os, re
import chess

BENCH = {'FRuDd_oXz4': 'r3', '6si_sctYAS0': 'r1', '1671V8LrEwk': 'r1', '26ZXZEiudhA': 'r1', '358seoKegqA': 'r4', 'PmStO-m1Eu4': 'r8'}

def bkey(fen):
  return ' '.join(fen.split(' ')[:3])

def after_of(fen, san):
  try:
    b = chess.Board(fen); b.push_san(san); return bkey(b.fen())
  except Exception:
    return None

def game_moves(V, bench=None, game=0):
  b = bench or os.environ.get('BENCH') or f"data/danya-build-benchmark-{BENCH.get(V.lstrip('-'), 'r1')}"
  c = json.load(open(f'{b}/clocks.json'))
  g = c.get(V) or c.get('-' + V.lstrip('-')) or c.get(V.lstrip('-')) or []
  return g[game]['moves'] if len(g) > game else []

def boards_of(V, bench=None):
  """{idea id: [ {after|at: key}, … ] or None} for every keyed idea of video V."""
  v = V.lstrip('-'); R = 'audit-reports/mirror/'
  K = json.load(open(f'{R}mirror--{v}.json'))['ideas']
  M = {str(r['id']): r for r in json.load(open(f'{R}map--{v}.json'))['records']}
  games = {}
  out = {}
  for k, x in K.items():
    co = x.get('coach') or {}
    # a video with two games: the idea's own game (26ZXZEiudhA)
    gi = co.get('game', x.get('game', 0)) or 0
    if gi not in games: games[gi] = game_moves(V, bench, gi)
    mv = games[gi]
    bs = []
    w = str(co.get('where') or '')
    ply = co.get('ply')
    m = re.match(r'^ply (\d+)$', w)
    if m: ply = int(m[1])
    if isinstance(ply, int) and 0 < ply < len(mv) and mv[ply].get('san'):
      a = after_of(mv[ply - 1]['fen'], mv[ply]['san'])
      if a: bs.append({'after': a})
      bs.append({'at': bkey(mv[ply - 1]['fen'])})
    m = re.match(r'^line board (\S+ \S+ \S+ \S+ \S+ \S+) (\S+)', w)
    if m:
      a = after_of(m[1], m[2])
      if a: bs.append({'after': a})
      bs.append({'at': bkey(m[1])})
    bd = (M.get(k) or {}).get('board') or {}
    if bd.get('fen'):
      bs.append({'at': bkey(bd['fen'])})
      if bd.get('move'):
        a = after_of(bd['fen'], bd['move'])
        if a: bs.append({'after': a})
    uniq = []
    for b in bs:
      if b not in uniq: uniq.append(b)
    out[k] = uniq or None
  return out

def record_board(r):
  """(before, after) keys of a walk record: a game walk row (fen, san) or a line walk row (fenBefore, fenAfter)."""
  if r.get('fenBefore') and r.get('fenAfter'): return bkey(r['fenBefore']), bkey(r['fenAfter'])
  if r.get('fen') and r.get('san'): return bkey(r['fen']), after_of(r['fen'], r['san'])
  return None, None

def on_board(boards, here):
  if boards is None: return True
  before, after = here
  return any(b.get('after') == after or (b.get('at') is not None and b['at'] in (before, after)) for b in boards)
