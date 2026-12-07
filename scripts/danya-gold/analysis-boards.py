"""Rebuild the analysis board on screen when it is not a game position: he branches off
the game in review (and in live side-lines) and walks other lines, traps, refutations.
For each idea whose frame matched nothing in the bank (screen-boards.json top < 62), beam
search from the game positions on screen around that time: apply legal moves, keep the
positions closest to the frame's 64 squares, up to MAX_DEPTH plies, until one matches.
Writes analysis-boards.json: per idea the matched FEN, its score, the base FEN and the
line (SAN) from the base, the orientation."""
import sys, os, json, glob, bisect, importlib.util, chess
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('pr', os.path.join(here, 'piece-reader.py'))
pr = importlib.util.module_from_spec(spec); spec.loader.exec_module(pr)
T = pr.load(os.environ.get('TEMPLATES', 'piece-templates.npz'))
gold_dir, bank_dir, frame_dir, screen_json, out = sys.argv[1:6]
MAX_DEPTH, BEAM, BASES, WINDOW = int(os.environ.get('DEPTH', 8)), int(os.environ.get('BEAM', 60)), 12, 240
ONLY = set(os.environ.get('ONLY', '').split(',')) - {''}
S = json.load(open(screen_json))

def grid_of(b, flip):
    g = []
    for r in range(8):
        row = []
        for c in range(8):
            f, rk = (7 - c, r) if flip else (c, 7 - r)
            p = b.piece_at(chess.square(f, rk))
            row.append(p.symbol() if p else '.')
        g.append(row)
    return g

def sc(grid, b, flip):
    g = grid_of(b, flip)
    return sum(grid[r][c] == g[r][c] for r in range(8) for c in range(8))

res = {}
for f in sorted(glob.glob(os.path.join(gold_dir, '*.json'))):
    d = json.load(open(f)); v = d['video']
    mv = [m for m in json.load(open(os.path.join(bank_dir, v + '.json')))['moves'] if m.get('fen')]
    ts = [m['t'] for m in mv]
    done = {}
    for n, i in enumerate(d['ideas']):
        r = S.get('%s#%d' % (v, n))
        if not r or i.get('dropped') or r['pieces'] < 4 or (r['top'] >= 62 and not ONLY):
            continue
        if ONLY and '%s#%d' % (v, n) not in ONLY:
            continue
        key = (v, r['t'])
        if key not in done:
            grid = pr.read_pieces(os.path.join(frame_dir, '%s_%s.jpg' % (v, r['t'])), T)
            # the moves he says around this moment (his words and the idea): a line he
            # walks is made of moves he names, so they lead the beam
            said = ' '.join((m.get('said') or '') for m in mv if abs(m['t'] - r['t']) <= 40) + ' ' + i['idea']
            said = said.replace('...', ' ').replace('…', ' ')
            def bonus(san):
                core = san.rstrip('+#')
                return 2 if core in said or core.replace('x', '') in said else 0
            # bases: game positions on screen within WINDOW s before the frame (and the
            # idea's own board), best-scoring first, both orientations
            k = bisect.bisect_right(ts, r['t'])
            cand = {m['fen'] for m in mv[max(0, k - 400):k] if r['t'] - m['t'] <= WINDOW}
            cand |= {m['fen'] for m in mv}  # any game position can be the branch point in review
            if i.get('fen'): cand.add(i['fen'])
            scored = sorted(((sc(grid, chess.Board(fen), fl), fen, fl) for fen in cand for fl in (False, True)), key=lambda x: -x[0])[:BASES]
            beam = [(s0, chess.Board(fen), fl, fen, []) for s0, fen, fl in scored]
            best = max(beam, key=lambda x: x[0])
            seen = set()
            for depth in range(MAX_DEPTH):
                nxt = []
                for s0, b, fl, base, line in beam:
                    for mvx in b.legal_moves:
                        b2 = b.copy(stack=False); san = b.san(mvx); b2.push(mvx)
                        k2 = (b2.board_fen(), fl)
                        if k2 in seen: continue
                        seen.add(k2)
                        nxt.append((sc(grid, b2, fl), b2, fl, base, line + [san], bonus(san)))
                if not nxt: break
                nxt.sort(key=lambda x: -(x[0] + x[5])); beam = [x[:5] for x in nxt[:BEAM]]
                top = max(beam, key=lambda x: x[0])
                if top[0] > best[0]: best = top
                if best[0] == 64: break
            done[key] = {'score': best[0], 'fen': best[1].fen(), 'flip': best[2], 'base': best[3], 'line': best[4]}
        res['%s#%d' % (v, n)] = dict(done[key], t=r['t'], gameTop=r['top'])
    print(v, sum(1 for k in res if k.startswith(v + '#')), flush=True)
json.dump(res, open(out, 'w'), indent=1)
