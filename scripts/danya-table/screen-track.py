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


if __name__ == '__main__':
    if sys.argv[1] == 'frames':
        frames(sys.argv[2], sys.argv[3], float(sys.argv[4]) if len(sys.argv) > 4 else 5.0)
    else:
        track(*sys.argv[2:7])
