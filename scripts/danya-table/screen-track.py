"""Rebuild the boards of a video from the SCREEN (2026-12-07, David: "Can we do this then for
the rest of the games if it doesn't cost any data?").

The tracker lost whole games (in 67 of 100 videos over a quarter of his words sat on the
last board it saw).  Here every board comes from the screen:

  frames:  screen-track.py frames <video> <out_dir> [every_s]
           one ffmpeg pass over the stream, one frame every `every_s` seconds (default 5)
           -> <out_dir>/<video>/<t>.jpg   (t = the frame's time in seconds)
  track:   screen-track.py track <video> <frame_root> <bank_dir> <train_frames> <out.json>
           reads each frame with the board reader (screen-learn.py: every video's known
           boards pooled, plus this video's own) and chains the reads by LEGAL moves:
             same    the board on screen is the current one (63+/64 squares)
             move    one or two legal moves from the current board make it
             jump    it is a board already seen (he clicks back and forth in review)
             line    one or two legal moves from a board already seen (an analysis line)
             new     a fresh game: the start position
             unknown none of these; the read is kept, never a guessed board
           writes the timeline: [{t, fen, kind, moves, score}] plus the counts.
  pick:    screen-track.py pick <video> <frame_root> <bank_dir> <boards_dir> <train_list> <out.json>
           (2026-12-08, Phase 1 gold boards) the reader may NEVER invent a board: each frame
           PICKS among candidates that exist — every position of the video's REAL games
           (recover-boards.py, <boards_dir>/<video>.json) and legal analysis lines one or two
           moves from a game position or from a board already picked.  Verdicts per frame:
             game        a real-game position (his play, or his review on the game)
             line        an analysis line from a real position (every move legal)
             other-game  a clear board far from every candidate (< 56/64): a database
                         sample or another game -> excluded from training
             unreadable  a board near a candidate but not readable to 63/64 -> held out
             no-board    the box shows no chess position
           Each pick carries top (its squares read alike), second (the best OTHER
           placement) and margin; margin >= 2 means no single misread square could have
           picked another board.

A board is only accepted at 63+/64 squares: the reader reads 99%+ of squares, and one
wrong square must not pick a different position.
"""
import sys, os, json, subprocess, importlib.util, collections
import chess

here = os.path.dirname(os.path.abspath(__file__))


def frames(v, out_dir, every=5.0):
    d = os.path.join(out_dir, v); os.makedirs(d, exist_ok=True)
    if os.path.exists(os.path.join(d, 'DONE')):
        return
    ytdlp = os.environ.get('YTDLP', '.venv/bin/yt-dlp')
    # download once at full speed (reading the stream live runs at about real time),
    # cut frames locally, then delete the video: the Mac has ~10 GB free
    vid = os.path.join(d, 'video.mp4')
    subprocess.run([ytdlp, '-q', '-f', 'bv*[height<=720][ext=mp4]/bv*[height<=720]', '-o', vid, '--',
                    'https://www.youtube.com/watch?v=' + v], check=False)
    if not os.path.exists(vid):
        print(v, 'download failed'); return
    tmp = os.path.join(d, '%06d.jpg')
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-i', vid, '-vf', 'fps=1/%s' % every,
                    '-q:v', '3', '-y', tmp], check=False)
    os.remove(vid)
    for f in sorted(os.listdir(d)):
        if f.endswith('.jpg') and f[:-4].isdigit() and len(f) == 10:
            t = (int(f[:-4]) - 1) * every + every / 2
            os.rename(os.path.join(d, f), os.path.join(d, '%.1f.jpg' % t))
    open(os.path.join(d, 'DONE'), 'w').write('')
    print(v, len(os.listdir(d)) - 1, 'frames')


def load_reader():
    spec = importlib.util.spec_from_file_location('sl', os.path.join(here, 'screen-learn2.py')
                                                  if os.path.exists(os.path.join(here, 'screen-learn2.py'))
                                                  else os.path.join(here, 'screen-learn.py'))
    sl = importlib.util.module_from_spec(spec); spec.loader.exec_module(sl)
    return sl


def grid_of(fen, flip, sl):
    return sl.labels(fen, flip)


def score(g, fen, sl):
    return max(sum(g[i][j] == s[i][j] for i in range(8) for j in range(8)) for s in (sl.labels(fen, False), sl.labels(fen, True)))


def key(fen):
    return ' '.join(fen.split()[:4])


def track(v, frame_root, bank_dir, train_list, out):
    sl = load_reader()
    vids = open(train_list).read().split()
    PX, PY, _ = sl.pooled(bank_dir, os.environ.get('TRAIN_FRAMES', 'frames'), vids, skip=v)
    X, Y, F = sl.examples(bank_dir, os.environ.get('TRAIN_FRAMES', 'frames'), v)
    if len(X):
        X, Y, F, _ = sl.clean(X, Y, F)
        import numpy as np
        PX = np.concatenate([PX, X]); PY = np.concatenate([PY, Y])
    bank = [m['fen'] for m in json.load(open(os.path.join(bank_dir, v + '.json')))['moves'] if m.get('fen')]
    seen = {}  # key -> fen, every accepted board
    for f in [chess.STARTING_FEN] + bank:
        seen[key(f)] = f
    d = os.path.join(frame_root, v)
    times = sorted(float(f[:-4]) for f in os.listdir(d) if f.endswith('.jpg'))
    cur, timeline, counts = None, [], collections.Counter()
    prev_flat = None
    for t in times:
        g = sl.read(PX, PY, os.path.join(d, '%.1f.jpg' % t))
        flat = ''.join(''.join(r) for r in g)
        if flat.count('K') != 1 or flat.count('k') != 1 or sum(c != '.' for c in flat) > 32:
            counts['no board'] += 1; continue
        found = None
        if cur and score(g, cur, sl) >= 63:
            found = (cur, 'same', [])
        if not found and cur:
            found = step(g, cur, sl, 'move') or step(g, other_side(cur), sl, 'move')
        if not found:
            best = max(seen.values(), key=lambda f: score(g, f, sl))
            if score(g, best, sl) >= 63:
                found = (best, 'jump', [])
        if not found:
            for base in reversed(list(seen.values())[-40:]):
                found = step(g, base, sl, 'line', depth=1)
                if found:
                    break
        # a fresh anchor only for a board far from every board seen (a game joined
        # mid-way): a near-miss of a known board is a misread square, and a misread
        # repeats on every identical frame, so two equal reads do not guard it
        if not found and prev_flat == flat and max(score(g, f, sl) for f in list(seen.values())[-60:]) < 56:
            a = anchor(g)
            if a:
                found = (a, 'read', [])
        prev_flat = flat
        if not found:
            counts['unknown'] += 1
            timeline.append({'t': t, 'fen': None, 'kind': 'unknown', 'screen': [''.join(r) for r in g]})
            continue
        fen, kind, moves = found
        counts[kind] += 1; seen[key(fen)] = fen; cur = fen
        if kind != 'same':
            timeline.append({'t': t, 'fen': fen, 'kind': kind, 'moves': moves, 'score': score(g, fen, sl)})
        elif timeline:
            timeline[-1]['until'] = t
    json.dump({'video': v, 'timeline': timeline, 'counts': dict(counts)}, open(out, 'w'))
    print(v, dict(counts))


def other_side(fen):
    p = fen.split(); p[1] = 'b' if p[1] == 'w' else 'w'; p[3] = '-'
    return ' '.join(p)


def anchor(g):
    # a board read the same on two frames in a row, with nothing chaining to it (a game
    # joined mid-way): take the read itself.  Orientation: White's king in the top half
    # means the board is flipped.  Side to move is unknown; the next move settles it.
    rows = [''.join(r) for r in g]
    wk = next(i for i, r in enumerate(rows) if 'K' in r)
    if wk < 4:
        rows = [r[::-1] for r in rows[::-1]]
    fen = '/'.join(''.join(c for c in r) for r in rows)
    out = []
    for r in rows:
        n, t = 0, ''
        for c in r:
            if c == '.': n += 1
            else:
                if n: t += str(n); n = 0
                t += c
        out.append(t + (str(n) if n else ''))
    b = chess.Board('/'.join(out) + ' w - - 0 1')
    if b.is_valid():
        return b.fen()
    b.turn = chess.BLACK
    return b.fen() if b.is_valid() else None


def step(g, base, sl, kind, depth=2):
    b = chess.Board(base)
    for m in b.legal_moves:
        b.push(m); f1 = b.fen()
        if score(g, f1, sl) >= 63:
            san = chess.Board(base).san(m); b.pop(); return (f1, kind, [san])
        if depth > 1:
            for m2 in list(b.legal_moves):
                b.push(m2)
                if score(g, b.fen(), sl) >= 63:
                    f2 = b.fen(); b.pop()
                    s1 = chess.Board(base).san(m); s2 = chess.Board(f1).san(m2); b.pop()
                    return (f2, kind, [s1, s2])
                b.pop()
        b.pop()
    return None


# ---------------------------------------------------------------- pick (Phase 1)
def placement(fen):
    return fen.split()[0]


def game_positions(boards_dir, v):
    """[(fen, gameId, ply)] of every real game of the video, in game order."""
    p = os.path.join(boards_dir, v + '.json')
    out = []
    if not os.path.exists(p):
        return out
    for g in json.load(open(p)).get('games') or []:
        for m in g.get('moves') or []:
            if m.get('fen'):
                out.append((m['fen'], g.get('gameId'), m.get('ply')))
    return out


class Grids:
    """Label grids of candidate placements, both orientations, cached as arrays."""
    def __init__(self, sl):
        import numpy as np
        self.np, self.sl, self.c = np, sl, {}

    def get(self, fen):
        k = placement(fen)
        if k not in self.c:
            np = self.np
            a = np.full((8, 8), '.', dtype='<U1')
            for sq, pc in chess.BaseBoard(k).piece_map().items():
                a[7 - chess.square_rank(sq), chess.square_file(sq)] = pc.symbol()
            if len(self.c) > 200000:  # clear BEFORE storing: the one asked for must stay
                self.c.clear()
            self.c[k] = np.stack([a, a[::-1, ::-1]])
        return self.c[k]

    def score(self, g, fen, flip=None):
        a = self.get(fen) == g
        s = a.reshape(2, -1).sum(axis=1)
        return int(s.max()) if flip is None else int(s[1 if flip else 0])


def line_from(base, depth=2):
    """Every position one or two legal moves from base: [(placement, [Move...])]."""
    b = chess.Board(base); out = []
    for m in list(b.legal_moves):
        b.push(m); out.append((b.board_fen(), [m]))
        if depth > 1:
            for m2 in list(b.legal_moves):
                b.push(m2); out.append((b.board_fen(), [m, m2])); b.pop()
        b.pop()
    return out


def play(base, moves):
    b = chess.Board(base); sans = []
    for m in moves:
        sans.append(b.san(m)); b.push(m)
    return b.fen(), sans


def pool_cached(sl, bank_dir, frame_dir, vids, v):
    """The pooled reader (500 examples per label and video: on 2Mys0GRUgM4, 30 read 196 game
    boards, 120 read 223, 500 read 225 with half the close picks) plus this
    video's own cleaned examples. Each video's share is cached in <cache>/<video>.npz: the
    clean step re-reads every frame against the rest and took ~10 minutes a run."""
    import numpy as np
    cache = os.environ.get('POOL_CACHE', 'st/pool-cache'); os.makedirs(cache, exist_ok=True)
    rng = np.random.default_rng(0)
    Xs, Ys = [], []
    for u in sorted(set(vids) | {v}):
        c = os.path.join(cache, u + '.npz')
        if not os.path.exists(c):
            if not os.path.exists(os.path.join(bank_dir, u + '.json')):
                continue
            X, Y, F = sl.examples(bank_dir, frame_dir, u)
            if len(X):
                X, Y, F, _ = sl.clean(X, Y, F)
            np.savez_compressed(c, X=X, Y=Y)
            print('pool cache', u, len(X), flush=True)
        z = np.load(c, allow_pickle=True); X, Y = z['X'], z['Y']
        if len(X) == 0:
            continue
        if u == v:
            if os.environ.get('POOL_OWN', '1') != '0':  # POOL_OWN=0: read without this video's own examples
                Xs.append(X); Ys.append(Y)
            continue
        if u not in vids:
            continue
        for lab in sorted(set(Y)):  # sorted: a set of str iterates in a per-process hash order, and the pool (so every read) changed run to run
            idx = rng.permutation(np.where(Y == lab)[0])[:int(os.environ.get('POOL_PER', 500))]
            Xs.append(X[idx]); Ys.append(Y[idx])
    return np.concatenate(Xs), np.concatenate(Ys)


def fast_read(sl, PX, PXn, PL, fr, k=3):
    """screen-learn.read (3 nearest labelled squares, majority) for all 64 squares in one
    matrix product: same answer, ~50x faster."""
    import numpy as np
    q = sl.feats(fr).reshape(64, -1).astype(np.float32)
    d = PXn[None, :] - 2 * q @ PX.T
    idx = np.argpartition(d, k, axis=1)[:, :k]
    out = []
    for r in range(64):
        order = idx[r][np.argsort(d[r, idx[r]])]
        votes = collections.Counter(PL[i] for i in order)
        out.append(votes.most_common(1)[0][0])
    return np.array(out).reshape(8, 8)


def pick(v, frame_root, bank_dir, boards_dir, train_list, out):
    import numpy as np, time
    t_start = time.time()
    sl = load_reader()
    vids = open(train_list).read().split()
    PX, PY = pool_cached(sl, bank_dir, os.environ.get('TRAIN_FRAMES', 'frames'), vids, v)
    PX = PX.astype(np.float32); PXn = (PX ** 2).sum(axis=1); PL = np.array([y[0] for y in PY])
    print(v, 'reader ready: %d examples, %.0fs' % (len(PX), time.time() - t_start), flush=True)
    G = Grids(sl)
    games = game_positions(boards_dir, v)
    gpos = {}  # placement -> (fen, gameId, ply), first occurrence
    for fen, gid, ply in [(chess.STARTING_FEN, None, 0)] + games:
        gpos.setdefault(placement(fen), (fen, gid, ply))
    gfens = [x[0] for x in gpos.values()]
    d = os.path.join(frame_root, v)
    times = sorted(float(f[:-4]) for f in os.listdir(d) if f.endswith('.jpg'))
    cur, recent, timeline, counts = None, [], [], collections.Counter()
    lines = {}  # placement -> (fen, base placement, moves) for analysis boards picked
    flips = collections.Counter()
    from PIL import Image
    sigs = {}
    for t in times:
        # the frame's layout outside the board (the stream panel with clocks and camera,
        # a database window, a study): an unmatched board in his live layout is one of
        # his own games the archive lacks, never a database sample
        sigs[t] = np.asarray(Image.open(os.path.join(d, '%.1f.jpg' % t)).convert('L').crop((0, 0, 560, 720))
                             .resize((14, 18)), np.float32).reshape(-1) / 255
        g = fast_read(sl, PX, PXn, PL, os.path.join(d, '%.1f.jpg' % t))
        flat = ''.join(g.reshape(-1))
        # a read with a misread king is still a board if a candidate reads 63+; only a read
        # that matches nothing AND has no board's shape is 'no-board' (decided below)
        boardlike = flat.count('K') == 1 and flat.count('k') == 1 and sum(c != '.' for c in flat) <= 32
        # 1. every real game position
        sc = sorted(((G.score(g, f), f) for f in gfens), reverse=True)
        cands = {placement(f): (s, f, 'game', None) for s, f in sc}
        # 2. analysis lines from the current board, the best game positions and recent picks
        # a game position read to 63+ cannot be beaten by a line board (any other board
        # differs on 2+ squares, so it can at best tie, and a tie keeps the game position):
        # only one ply around it is read, for the margin.  Below 63, the full search.
        if sc[0][0] < 64 and (boardlike or sc[0][0] >= 58):
            if sc[0][0] >= 63:
                bases, depth = [sc[0][1]], 1
            else:
                bases, depth = [], 2
                for f in ([cur] if cur else []) + [f for _, f in sc[:2]] + recent[-6:]:
                    if f and placement(f) not in [placement(b) for b in bases]:
                        bases.append(f)
            for base in bases:
                for k, mv in line_from(base, depth):
                    if k in cands and cands[k][2] == 'game':
                        continue
                    s = G.score(g, k)
                    if k not in cands or s > cands[k][0]:
                        cands[k] = (s, k, 'line', (base, mv))
        ranked = sorted(cands.values(), key=lambda x: -x[0])
        # an analysis line's full position (side to move, the route) only for the winner
        if ranked[0][2] == 'line':
            s0, _, _, (base, mv) = ranked[0]
            f, sans = play(base, mv)
            rb = lines.get(placement(base))
            root = rb[1] if rb else placement(base)
            ranked[0] = (s0, f, 'line', (base, root, (rb[2] if rb else []) + sans))
        top, fen, kind, how = ranked[0]
        second = ranked[1][0] if len(ranked) > 1 else 0
        # a tie between placements: keep the one the chain is on (the current board, then
        # a real game position), never a guess; the margin 0 stays on the record
        if len(ranked) > 1 and ranked[1][0] == top:
            ties = [x for x in ranked if x[0] == top]
            pref = [x for x in ties if cur and placement(x[1]) == placement(cur)] or \
                   [x for x in ties if x[2] == 'game'] or ties
            top, fen, kind, how = pref[0]
            if kind == 'line' and len(how) == 2:
                base, mv = how
                f, sans = play(base, mv)
                rb = lines.get(placement(base))
                root = rb[1] if rb else placement(base)
                fen, how = f, (base, root, (rb[2] if rb else []) + sans)
        row = {'t': t, 'top': top, 'second': second, 'margin': top - second,
               'screen': [''.join(r) for r in g],
               'runner': ranked[1][1] if len(ranked) > 1 and ranked[1][2] == 'game' else (placement(ranked[1][1]) if len(ranked) > 1 else None)}
        if top >= 63:
            row.update(kind=kind, fen=fen)
            flips[G.score(g, fen, True) > G.score(g, fen, False)] += 1
            if kind == 'game':
                _, gid, ply = gpos[placement(fen)]
                row.update(gameId=gid, ply=ply)
            else:
                base, root, path = how
                row.update(base=gpos[root][0] if root in gpos else base, line=path)
                lines[placement(fen)] = (fen, root, path)
            cur = fen
            if placement(fen) not in [placement(r) for r in recent[-12:]]:
                recent.append(fen)
        elif not boardlike:
            row.update(kind='no-board', near=fen)
        else:
            row.update(kind='other-game' if top < 56 else 'unreadable', near=fen)
        counts[row['kind']] += 1
        timeline.append(row)
        if len(timeline) % 25 == 0:
            print(v, 'frame %d/%d t=%.0f %s %.0fs' % (len(timeline), len(times), t, dict(counts), time.time() - t_start), flush=True)
    live = [sigs[r['t']] for r in timeline if r['kind'] == 'game']
    if live:
        ref = np.median(np.array(live), axis=0)
        for r in timeline:
            r['layout'] = round(float(np.abs(sigs[r['t']] - ref).mean()), 4)
    json.dump({'video': v, 'timeline': timeline, 'counts': dict(counts),
               'flipped': flips[True], 'notFlipped': flips[False]}, open(out, 'w'))
    print(v, dict(counts), 'margin<2:', sum(1 for r in timeline if r.get('kind') in ('game', 'line') and r['margin'] < 2), flush=True)


if __name__ == '__main__':
    if sys.argv[1] == 'frames':
        frames(sys.argv[2], sys.argv[3], float(sys.argv[4]) if len(sys.argv) > 4 else 5.0)
    elif sys.argv[1] == 'pick':
        pick(*sys.argv[2:8])
    else:
        track(*sys.argv[2:7])
