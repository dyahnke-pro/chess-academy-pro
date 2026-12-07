"""Read the PIECES on screen, not just white/black/empty (2026-12-07: colour-only reading
let an analysis line swap a queen and a pawn and still score 63/64).  Templates are learnt
from frames whose board is already known (screen-boards matched 64/64): per (piece, colour,
light/dark square) the mean foreground mask at 24x24.  A square is read by its colour
(frame-board's reader) and the nearest template of that colour.

  train:  piece-reader.py train <gold> <frames> <screen-boards.json> <templates.npz>
  read:   import; read_pieces(path, templates) -> 8x8 of 'P','n',... or '.' (screen order)
"""
import sys, os, json, glob, importlib.util, chess
import numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('fb', os.path.join(here, 'frame-board.py'))
fb = importlib.util.module_from_spec(spec); spec.loader.exec_module(fb)
N = 24

def squares(path, box=(560, 0, 1280, 720)):
    im = Image.open(path).convert('RGB')
    if im.size != (1280, 720): im = im.resize((1280, 720))
    a = np.asarray(im).astype(np.int16)
    x0, y0, x1, y1 = box; s = (x1 - x0) // 8
    out = []
    for r in range(8):
        row = []
        for c in range(8):
            sq = a[y0 + r * s:y0 + (r + 1) * s, x0 + c * s:x0 + (c + 1) * s]
            ring = np.concatenate([sq[3:6].reshape(-1, 3), sq[-6:-3].reshape(-1, 3), sq[:, 3:6].reshape(-1, 3), sq[:, -6:-3].reshape(-1, 3)])
            bg = np.median(ring, axis=0)
            mask = (np.abs(sq - bg).sum(axis=2) > 60).astype(np.float32)
            small = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).resize((N, N), Image.BILINEAR)).astype(np.float32) / 255
            light = (0.3 * bg[0] + 0.59 * bg[1] + 0.11 * bg[2]) > 170
            row.append((small, bool(light)))
        out.append(row)
    return out

def fen_symbols(fen, flip):
    b = chess.Board(fen); g = []
    for r in range(8):
        row = []
        for c in range(8):
            f, rk = (7 - c, r) if flip else (c, 7 - r)
            p = b.piece_at(chess.square(f, rk)); row.append(p.symbol() if p else '.')
        g.append(row)
    return g

def train(gold_dir, frame_dir, sb_json, out):
    S = json.load(open(sb_json)); acc = {}
    seen = set()
    for f in sorted(glob.glob(os.path.join(gold_dir, '*.json'))):
        v = json.load(open(f))['video']
        if v in os.environ.get('HOLDOUT', '').split(','): continue
        for k, r in S.items():
            if not k.startswith(v + '#') or r['top'] != 64: continue
            fr = os.path.join(frame_dir, '%s_%s.jpg' % (v, r['t']))
            if fr in seen or not os.path.exists(fr): continue
            seen.add(fr)
            sq = squares(fr); sy = fen_symbols(r['fen'], r['flip'])
            for i in range(8):
                for j in range(8):
                    if sy[i][j] == '.': continue
                    key = '%s%d' % (sy[i][j], int(sq[i][j][1]))
                    acc.setdefault(key, []).append(sq[i][j][0])
    # nearest examples, not a mean: a white pawn and a white bishop on a light square
    # show only their outlines and their means blur together (98.9% -> see pr-eval)
    rnd = np.random.default_rng(0)
    keep = {}
    for k, xs in acc.items():
        idx = rnd.permutation(len(xs))[:400]
        keep[k] = np.stack([xs[i] for i in idx])
    np.savez(out, **keep)
    print(len(seen), 'frames;', {k: len(xs) for k, xs in sorted(acc.items())})

def load(path):
    z = np.load(path, allow_pickle=True)
    return {k: z[k] for k in z.files if k != 'counts'}

K = 5

def read_pieces(path, T):
    occ = fb.read_squares(path); sq = squares(path); g = []
    for i in range(8):
        row = []
        for j in range(8):
            if occ[i][j] == '.': row.append('.'); continue
            m, light = sq[i][j]
            want_upper = occ[i][j] == 'W'
            ds = []
            for k, t in T.items():
                if k[0].isupper() != want_upper or int(k[1]) != int(light): continue
                d = ((t - m) ** 2).reshape(len(t), -1).sum(axis=1)
                ds += [(float(x), k[0]) for x in np.sort(d)[:K]]
            ds.sort()
            votes = {}
            for _, k in ds[:K]: votes[k] = votes.get(k, 0) + 1
            row.append(max(votes, key=votes.get) if votes else '.')
        g.append(row)
    return g

def score(g, fen, flip):
    s = fen_symbols(fen, flip)
    return sum(g[i][j] == s[i][j] for i in range(8) for j in range(8))

if __name__ == '__main__' and sys.argv[1] == 'train':
    train(*sys.argv[2:6])
