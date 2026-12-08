"""A board reader learnt PER VIDEO from the video's own tracked boards (2026-12-07).

The gold reader was taught on one board theme; the speedruns use several (blue marble,
last-move highlights in cyan), and on -B2wrOqn5sQ it read only 22 of 34 known boards.
Every video carries its own labels: the bank's tracked moments (boardSource not
'recovered') were read from the pixels at their time, so the frame at that time shows
that board.  Each square is a small colour picture; a square is read by its nearest
labelled squares from the SAME video.  Accuracy is measured leaving each frame out.

  times:  screen-learn.py times <bank_dir> <out_dir> <video>...   -> <out_dir>/train-frames.txt
  eval:   screen-learn.py eval  <bank_dir> <frame_dir> <video>... -> held-out square accuracy
  check:  screen-learn.py check <out_dir> <frame_dir> <bank_dir>  -> <out_dir>/screen.json
          (the ideas.json from screen-table.py times; same verdicts as screen-table.py)
"""
import sys, os, json, collections
import numpy as np
from PIL import Image
import chess

BOX = (560, 0, 1280, 720)
N = 20
W = 60  # repeats of the colour terms, so they weigh like the shape
DT = 1.0  # the frame a second after the tracked time: the board is settled


def feats(path):
    """Per square: the piece's SHAPE (pixels unlike the square's own background, so any
    board theme or last-move highlight reads the same) and its COLOUR (how much lighter
    or darker the piece is than its square), weighted so colour counts as much as shape."""
    im = Image.open(path).convert('RGB')
    if im.size != (1280, 720):
        im = im.resize((1280, 720))
    a = np.asarray(im).astype(np.float32)
    x0, y0, x1, y1 = BOX; s = (x1 - x0) // 8
    out = np.zeros((8, 8, 2 * N * N + 2 * W), np.float32)
    for r in range(8):
        for c in range(8):
            sq = a[y0 + r * s:y0 + (r + 1) * s, x0 + c * s:x0 + (c + 1) * s]
            ring = np.concatenate([sq[3:6].reshape(-1, 3), sq[-6:-3].reshape(-1, 3),
                                   sq[:, 3:6].reshape(-1, 3), sq[:, -6:-3].reshape(-1, 3)])
            bg = np.median(ring, axis=0)
            diff = np.abs(sq - bg).sum(axis=2)
            mask = (diff > 60).astype(np.float32)
            small = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).resize((N, N), Image.BILINEAR), np.float32) / 255
            lum = sq @ np.array([0.3, 0.59, 0.11], np.float32)
            bgl = float(bg @ np.array([0.3, 0.59, 0.11], np.float32))
            # signed lightness against the square: inner detail (a queen's crown, a pawn's
            # plain head) that a dark piece on a dark square shows only in shades
            shade = np.asarray(Image.fromarray(np.clip(128 + (lum - bgl) / 2, 0, 255).astype(np.uint8)).resize((N, N), Image.BILINEAR), np.float32) / 255 - 0.5
            fg = lum[mask > 0]
            frac = float(mask.mean())
            # a white piece is mostly light pixels with a dark outline, a black one mostly dark
            light = float((fg > 160).mean()) if fg.size else 0.0
            dark = float((fg < 90).mean()) if fg.size else 0.0
            out[r, c] = np.concatenate([small.reshape(-1), shade.reshape(-1) * 2, np.full(W, light - dark), np.full(W, frac * 3)])
    return out


def labels(fen, flip):
    b = chess.Board(fen); g = []
    for r in range(8):
        row = []
        for c in range(8):
            f, rk = (7 - c, r) if flip else (c, 7 - r)
            p = b.piece_at(chess.square(f, rk)); row.append(p.symbol() if p else '.')
        g.append(row)
    return g


def tracked(bank_dir, v):
    mv = json.load(open(os.path.join(bank_dir, v + '.json')))['moves']
    return [m for m in mv if m.get('fen') and m.get('boardSource') != 'recovered']


def frame_name(frame_dir, v, t):
    return os.path.join(frame_dir, '%s_%s.jpg' % (v, round(t * 2) / 2))


def times(bank_dir, out, videos):
    os.makedirs(out, exist_ok=True)
    rows = set()
    for v in videos:
        for m in tracked(bank_dir, v):
            rows.add((v, round((m['t'] + DT) * 2) / 2))
    open(os.path.join(out, 'train-frames.txt'), 'w').write(''.join(f'{v} {t}\n' for v, t in sorted(rows)))
    print(len(rows), 'training frames')


_EX = {}


def examples(bank_dir, frame_dir, v):
    if (bank_dir, frame_dir, v) not in _EX:
        _EX[(bank_dir, frame_dir, v)] = _examples(bank_dir, frame_dir, v)
    return _EX[(bank_dir, frame_dir, v)]


def _examples(bank_dir, frame_dir, v):
    """(frame index, features, label) per square of every tracked frame; the board's
    orientation is the one whose empty squares look most alike (a flipped labelling
    puts pieces where the frame shows empty squares)."""
    X, Y, F = [], [], []
    for k, m in enumerate(tracked(bank_dir, v)):
        fr = frame_name(frame_dir, v, m['t'] + DT)
        if not os.path.exists(fr):
            continue
        a = feats(fr)
        best = None
        for flip in (False, True):
            g = labels(m['fen'], flip)
            empty = np.array([a[r, c] for r in range(8) for c in range(8) if g[r][c] == '.'])
            spread = float(empty.std(axis=0).mean()) if len(empty) else 9
            if best is None or spread < best[0]:
                best = (spread, g)
        g = best[1]
        for r in range(8):
            for c in range(8):
                X.append(a[r, c]); Y.append(g[r][c] + str((r + c) % 2)); F.append(k)
    return np.array(X), np.array(Y), np.array(F)


_CL = {}


def clean(X, Y, F):
    key = (len(X), float(X.sum()) if len(X) else 0.0)
    if key not in _CL:
        _CL[key] = _clean(X, Y, F)
    return _CL[key]


def _clean(X, Y, F):
    """Drop frames whose own board disagrees with the rest on 3+ squares: the tracker's
    time was off (an analysis board, a piece mid-move), so the label is wrong there.
    Returns the kept examples and the dropped frame ids (reported, never silent)."""
    dropped = []
    for f in sorted(set(F)):
        tr = F != f
        if tr.sum() == 0:
            continue
        idx = np.where(F == f)[0]
        wrong = sum(knn(X[tr], Y[tr], X[i]) != Y[i][0] for i in idx)
        if wrong >= 3:
            dropped.append(int(f))
    keep = ~np.isin(F, dropped)
    return X[keep], Y[keep], F[keep], dropped


def knn(X, Y, q, k=3):
    d = ((X - q) ** 2).sum(axis=1)
    idx = np.argsort(d)[:k]
    votes = collections.Counter(Y[i][0] for i in idx)
    return votes.most_common(1)[0][0]


def evaluate(bank_dir, frame_dir, videos):
    for v in videos:
        X, Y, F = examples(bank_dir, frame_dir, v)
        if len(X) == 0:
            print(v, 'no training frames'); continue
        X, Y, F, dropped = clean(X, Y, F)
        print(v, 'label-noise frames dropped:', len(dropped))
        right = n = 0; bad = collections.Counter()
        for f in sorted(set(F)):
            tr = F != f
            for i in np.where(F == f)[0]:
                p = knn(X[tr], Y[tr], X[i]); n += 1
                if p == Y[i][0]:
                    right += 1
                else:
                    bad[(Y[i][0], p)] += 1
        print('%s: %d frames, held-out squares %.2f%% (%d/%d) worst %s' % (
            v, len(set(F)), 100 * right / n, right, n, bad.most_common(3)))


def read(X, Y, fr):
    a = feats(fr)
    return [[knn(X, Y, a[r, c]) for c in range(8)] for r in range(8)]


def check(out, frame_dir, bank_dir):
    rows = json.load(open(os.path.join(out, 'ideas.json')))
    model, fens, cache, res = {}, {}, {}, []
    for r in rows:
        v = r['video']
        if v not in model:
            if 'pool' not in model:
                vids = sorted({x['video'] for x in rows} | set(os.environ.get('POOL', '').split()) - {''})
                model['pool'] = pooled(bank_dir, frame_dir, vids)[:2]
            X, Y, F = examples(bank_dir, frame_dir, v)
            if len(X):
                X, Y, F, _ = clean(X, Y, F)
                model[v] = (np.concatenate([model['pool'][0], X]), np.concatenate([model['pool'][1], Y]))
            else:
                model[v] = model['pool']
            mv = json.load(open(os.path.join(bank_dir, v + '.json')))['moves']
            fens[v] = list(dict.fromkeys([chess.STARTING_FEN] + [m['fen'] for m in mv if m.get('fen')]))
        X, Y = model[v]
        fr = frame_name(frame_dir, v, r['t'])
        if len(X) == 0 or not os.path.exists(fr):
            res.append(dict(r, verdict='no frame' if len(X) else 'no reader')); continue
        if fr not in cache:
            g = read(X, Y, fr)
            sc = lambda fen: max(sum(g[i][j] == s[i][j] for i in range(8) for j in range(8))
                                 for s in (labels(fen, False), labels(fen, True)))
            ranked = sorted(((sc(f), f) for f in fens[v]), reverse=True)
            cache[fr] = (g, sum(c != '.' for row in g for c in row), ranked[:2], sc)
        g, pieces, ranked, sc = cache[fr]
        own = sc(r['fen']); top, best = ranked[0]; second = ranked[1][0] if len(ranked) > 1 else 0
        flat = ''.join(''.join(row) for row in g)
        if pieces < 4 or pieces > 32 or flat.count('K') != 1 or flat.count('k') != 1:
            verdict = 'no board on screen'  # not a chess position: the box shows something else
        elif own >= 63:
            verdict = 'match'
        elif top >= 63 and top > second:
            verdict = 'set from screen'
        else:
            verdict = 'screen not in bank'
        res.append(dict(r, own=own, top=top, screenFen=best if verdict == 'set from screen' else None,
                        screen=[''.join(x) for x in g], pieces=pieces, verdict=verdict))
    json.dump(res, open(os.path.join(out, 'screen.json'), 'w'))
    print(dict(collections.Counter(x['verdict'] for x in res)))


PER = 30  # examples kept per (square label, video): many themes, a fast nearest-neighbour


def pooled(bank_dir, frame_dir, videos, skip=None):
    Xs, Ys, Vs, report = [], [], [], {}
    rng = np.random.default_rng(0)
    for v in videos:
        if v == skip:
            continue
        X, Y, F = examples(bank_dir, frame_dir, v)
        if len(X) == 0:
            continue
        X, Y, F, dropped = clean(X, Y, F)
        report[v] = (len(set(F)), len(dropped))
        for lab in sorted(set(Y)):  # sorted: set order changes per process (hash seed)
            idx = np.where(Y == lab)[0]
            idx = rng.permutation(idx)[:PER]
            Xs.append(X[idx]); Ys += list(Y[idx]); Vs += [v] * len(idx)
    return (np.concatenate(Xs) if Xs else np.zeros((0, N * N * 3), np.float32)), np.array(Ys), report


def evalpool(bank_dir, frame_dir, videos):
    """Leave one VIDEO out: the reader never saw this video's boards (an unseen theme
    is read as well as a seen one, or it is not ready)."""
    tot = [0, 0]
    for v in videos:
        X, Y, F = examples(bank_dir, frame_dir, v)
        if len(X) == 0:
            continue
        X, Y, F, _ = clean(X, Y, F)
        PX, PY, _ = pooled(bank_dir, frame_dir, videos, skip=v)
        right = sum(knn(PX, PY, X[i]) == Y[i][0] for i in range(len(X)))
        tot[0] += right; tot[1] += len(X)
        print('%s: held-out video squares %.2f%% (%d/%d)' % (v, 100 * right / len(X), right, len(X)), flush=True)
    print('ALL: %.2f%% (%d/%d)' % (100 * tot[0] / max(tot[1], 1), tot[0], tot[1]))


def evalown(bank_dir, frame_dir, videos):
    """How the reader is USED: the pool of every other video plus this video's own boards,
    each frame read with itself left out."""
    tot = [0, 0]; boards = [0, 0]
    rng = np.random.default_rng(1)
    only = os.environ.get('EVAL_ONLY', '').split()
    for v in (only or videos):
        X, Y, F = examples(bank_dir, frame_dir, v)
        if len(X) == 0:
            continue
        X, Y, F, _ = clean(X, Y, F)
        PX, PY, _ = pooled(bank_dir, frame_dir, videos, skip=v)
        right = n = 0
        for f in sorted(set(F)):
            tr = np.where(F != f)[0]
            own = []
            for lab in set(Y[tr]):  # this video's own examples, thinned like the pool
                idx = tr[Y[tr] == lab]
                own += list(rng.permutation(idx)[:PER])
            QX = np.concatenate([PX, X[own]]); QY = np.concatenate([PY, Y[own]])
            ok = 0
            for i in np.where(F == f)[0]:
                hit = knn(QX, QY, X[i]) == Y[i][0]; right += hit; ok += hit; n += 1
            boards[0] += ok >= 63; boards[1] += 1
        tot[0] += right; tot[1] += n
        print('%s: own+pool squares %.2f%% (%d/%d)' % (v, 100 * right / n, right, n), flush=True)
    print('ALL: %.2f%% (%d/%d); boards read 63+/64: %d/%d' % (100 * tot[0] / max(tot[1], 1), tot[0], tot[1], boards[0], boards[1]))


def evalid(bank_dir, frame_dir, videos):
    """What the rebuild needs: at each known board, does the read pick the RIGHT
    position among the candidates the chain would try (the board before, every
    position one or two legal moves from it, every board already seen), clear of
    the runner-up by two squares or more?  Each frame read with itself left out."""
    import chess as ch
    only = os.environ.get('EVAL_ONLY', '').split()
    rng = np.random.default_rng(1)
    tot = collections.Counter()
    key = lambda f: ' '.join(f.split()[:4])
    for v in (only or videos):
        X, Y, F = examples(bank_dir, frame_dir, v)
        if len(X) == 0:
            continue
        X, Y, F, dropped = clean(X, Y, F)
        PX, PY, _ = pooled(bank_dir, frame_dir, videos, skip=v)
        tm = tracked(bank_dir, v)
        seen = [ch.STARTING_FEN]
        c = collections.Counter()
        for f in sorted(set(F)):
            tr = np.where(F != f)[0]
            own = []
            for lab in set(Y[tr]):
                idx = tr[Y[tr] == lab]
                own += list(rng.permutation(idx)[:PER])
            QX = np.concatenate([PX, X[own]]); QY = np.concatenate([PY, Y[own]])
            fr = frame_name(frame_dir, v, tm[f]['t'] + DT)
            g = read(QX, QY, fr)
            label = tm[f]['fen']
            prev = tm[f - 1]['fen'] if f > 0 else ch.STARTING_FEN
            cands = {key(x): x for x in seen}
            b = ch.Board(prev); cands[key(prev)] = prev
            for m1 in list(b.legal_moves):
                b.push(m1); cands[key(b.fen())] = b.fen()
                for m2 in list(b.legal_moves):
                    b.push(m2); cands[key(b.fen())] = b.fen(); b.pop()
                b.pop()
            sc = lambda fen: max(sum(g[i][j] == s[i][j] for i in range(8) for j in range(8)) for s in (labels(fen, False), labels(fen, True)))
            ranked = sorted(((sc(x), k) for k, x in cands.items()), reverse=True)
            top, tk = ranked[0]; second = ranked[1][0] if len(ranked) > 1 else 0
            right = tk == key(label)
            c['frames'] += 1
            if right and top - second >= 2: c['right-clear'] += 1
            elif right: c['right-close'] += 1
            elif key(label) not in cands: c['label-not-candidate'] += 1
            else:
                c['wrong'] += 1
                # is the pick the NEXT tracked board (the frame a move ahead of its label)?
                nxt = [key(tm[j]['fen']) for j in range(f + 1, min(f + 3, len(tm)))]
                c['wrong-is-next-board'] += tk in nxt
                if os.environ.get('SHOW_WRONG'):
                    print('  WRONG t=%s label=%s pick=%s top=%d labelscore=%d' % (tm[f]['t'], key(label), tk, top, sc(label)), flush=True)
            seen.append(label)
        tot.update(c)
        print(v, dict(c), 'label-noise frames dropped:', len(dropped), flush=True)
    print('ALL', dict(tot), 'right-clear %.2f%%' % (100 * tot['right-clear'] / max(1, tot['frames'])))


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'times':
        times(sys.argv[2], sys.argv[3], sys.argv[4:])
    elif cmd == 'evalid':
        evalid(sys.argv[2], sys.argv[3], open(sys.argv[4]).read().split())
    elif cmd == 'evalown':
        evalown(sys.argv[2], sys.argv[3], open(sys.argv[4]).read().split())
    elif cmd == 'evalpool':
        evalpool(sys.argv[2], sys.argv[3], open(sys.argv[4]).read().split())
    elif cmd == 'eval':
        evaluate(sys.argv[2], sys.argv[3], sys.argv[4:])
    else:
        check(*sys.argv[2:5])
