#!/usr/bin/env python3
"""Read Danya's own arrows and square marks off the video frames (2026-12-08, David: "see
those arrows? that needs to be in my app as well" -> "yes" to recording his arrows).

What he draws while he talks is exactly where he points the student's eye, so it is the
gold for our arrows and highlights. Runs on the Mac with the frames (no usage):

  read-arrows.py <video> <frame_dir> <pick_dir> <out_dir>
      frames <frame_dir>/<video>/<t>.jpg, boards from <pick_dir>/<video>.json (the picker's
      timeline: its screen grid fixes the orientation) -> <out_dir>/<video>.json:
      [{t, fen, flipped, arrows: [[from, to], ...], marks: {red: [...], cyan: [...]}}]
      (only frames that show an arrow or a mark).

How: the main board sits in BOX (720 px, 90 px squares). Arrow pixels are his orange;
an arrow runs from one square's centre to another's (straight, or an L for a knight), so
for every pair of orange squares the straight / L path between their centres is tested
for orange cover; the longest covered paths are the arrows (sub-paths of a longer arrow
are dropped). The head is the end with more orange around it (the triangle). Crossing
arrows stay apart because each is a separate centre-to-centre path. A square is MARKED
when most of it is filled red (his right-click mark) or cyan. Frames whose board is not
the main layout (a database sample on the left) are skipped.
"""
import sys, os, json
import numpy as np
from PIL import Image

BOX = (560, 0, 1280, 720)
S = 90


def masks(path):
    im = Image.open(path).convert('RGB')
    if im.size != (1280, 720):
        im = im.resize((1280, 720))
    a = np.asarray(im).astype(np.int16)[BOX[1]:BOX[3], BOX[0]:BOX[2]]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    orange = (r > 215) & (g > 120) & (g < 205) & (b < 90) & (r - b > 150)
    red = (r > 180) & (g < 90) & (b < 100) & (r - g > 110)
    cyan = (b > 170) & (g > 150) & (r < 120)
    return orange, red, cyan


def centre(rc):
    return (rc[0] * S + S // 2, rc[1] * S + S // 2)


def cover(m, p, q, n=40, skip=0.0):
    """Share of samples on the segment p->q (pixel y,x) that are orange (5x5 neighbourhood),
    leaving out `skip` pixels at each end (a tail starts at the piece's edge, not its
    centre, and the piece itself is not orange)."""
    L = max(1.0, ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2) ** 0.5)
    f0, f1 = min(0.45, skip / L), max(0.55, 1 - skip / L)
    hit = 0
    for k in range(n + 1):
        f = f0 + (f1 - f0) * k / n
        y = int(round(p[0] + (q[0] - p[0]) * f)); x = int(round(p[1] + (q[1] - p[1]) * f))
        y0, y1, x0, x1 = max(0, y - 1), min(m.shape[0], y + 2), max(0, x - 1), min(m.shape[1], x + 2)
        hit += bool(m[y0:y1, x0:x1].any())
    return hit / (n + 1)


def paths(m, a, b):
    """Candidate arrow shapes between square a and b: straight (rook/bishop line or any
    straight line), or the two L's for a knight jump. Returns the best cover."""
    pa, pb = centre(a), centre(b)
    dr, dc = abs(a[0] - b[0]), abs(a[1] - b[1])
    # an arrow follows a move: a rank, file or diagonal, or a knight's L (drawn bent)
    best = cover(m, pa, pb, skip=0.38 * S) if (dr == 0 or dc == 0 or dr == dc) else 0.0
    return best


def knight_arrow(m, a, b):
    """A knight arrow from a to b, drawn bent: the two-square leg first, then the one-square
    leg, ending in a head at b (wider than the shaft). Directed, so a line through two
    crossing shafts does not pass for one."""
    dr, dc = b[0] - a[0], b[1] - a[1]
    if {abs(dr), abs(dc)} != {1, 2}:
        return False
    mid = (b[0], a[1]) if abs(dr) == 2 else (a[0], b[1])
    pa, pm, pb = centre(a), centre(mid), centre(b)
    if min(cover(m, pa, pm, 20, skip=0.38 * S), cover(m, pm, pb, 20, skip=0.0)) < 0.95:
        return False
    return width(m, mid, b) / 3.0 >= 1.3 * shaft(m, a, mid)


def arrows(m):
    sq = [(r, c) for r in range(8) for c in range(8) if m[r * S:(r + 1) * S, c * S:(c + 1) * S].mean() > 0.003]
    if len(sq) < 2 or len(sq) > 30:
        return []
    segs = []
    knights = []
    for i in range(len(sq)):
        for j in range(i + 1, len(sq)):
            a, b = sq[i], sq[j]
            if paths(m, a, b) >= 0.95:
                segs.append((a, b))
            for s_, t_ in ((a, b), (b, a)):
                if knight_arrow(m, s_, t_):
                    knights.append((s_, t_))
    # drop a segment lying inside a longer covered one (both ends on its line)
    def inside(s, t):
        (a, b), (c, d) = s, t
        if s == t:
            return False
        for e in (a, b):
            if e not in (c, d):
                v1 = (d[0] - c[0], d[1] - c[1]); v2 = (e[0] - c[0], e[1] - c[1])
                if v1[0] * v2[1] - v1[1] * v2[0] != 0:
                    return False
                lam = (v2[0] * v1[0] + v2[1] * v1[1]) / float(v1[0] ** 2 + v1[1] ** 2)
                if not (0 <= lam <= 1):
                    return False
        return True
    segs = [s for s in segs if not any(inside(s, t) for t in segs)]
    # a knight's L arrow also covers its own two legs: drop them
    Ls = knights
    def on_L(s):
        for a, b in Ls:
            if s == (a, b):
                return False
            pts = {a, b, (a[0], b[1]), (b[0], a[1])}
            if s[0] in pts and s[1] in pts:
                return True
        return False
    segs = [s for s in segs if not on_L(s)]
    out = []
    for a, b in segs:
        wa, wb = width(m, b, a), width(m, a, b)
        out.append((a, b) if wb >= wa else (b, a))
    return out + Ls


def shaft(m, a, b):
    """Orange pixels across the line at its middle (the L's first leg for a knight)."""
    pa, pb = centre(a), centre(b)
    if {abs(a[0] - b[0]), abs(a[1] - b[1])} == {1, 2}:
        mid = (a[0], b[1]) if abs(a[1] - b[1]) == 2 else (b[0], a[1])
        pb = centre(mid)
    L = max(1.0, ((pb[0] - pa[0]) ** 2 + (pb[1] - pa[1]) ** 2) ** 0.5)
    uy, ux = (pb[0] - pa[0]) / L, (pb[1] - pa[1]) / L
    cy, cx = (pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2
    return max(1, sum(1 for w in range(-30, 31)
                      if 0 <= int(round(cy + ux * w)) < m.shape[0] and 0 <= int(round(cx - uy * w)) < m.shape[1]
                      and m[int(round(cy + ux * w)), int(round(cx - uy * w))]))


def width(m, a, b):
    """The arrow's width just short of b (the head is a triangle, about twice the shaft):
    orange pixels across the line, summed over three cuts at 20-40% of a square from b."""
    pa, pb = centre(a), centre(b)
    L = max(1.0, ((pb[0] - pa[0]) ** 2 + (pb[1] - pa[1]) ** 2) ** 0.5)
    uy, ux = (pb[0] - pa[0]) / L, (pb[1] - pa[1]) / L
    tot = 0
    for back in (0.2 * S, 0.3 * S, 0.4 * S):
        cy, cx = pb[0] - uy * back, pb[1] - ux * back
        for w in range(-30, 31):
            y = int(round(cy + ux * w)); x = int(round(cx - uy * w))
            if 0 <= y < m.shape[0] and 0 <= x < m.shape[1] and m[y, x]:
                tot += 1
    return tot


def name(rc, flipped):
    r, c = rc
    if flipped:
        return 'hgfedcba'[c] + str(r + 1)
    return 'abcdefgh'[c] + str(8 - r)


def flipped_of(entry):
    """The picker's screen grid against its FEN: a flipped screen shows rank 1 on top."""
    fen = entry.get('fen')
    scr = entry.get('screen')
    if not fen or not scr:
        return None
    rows = []
    for row in fen.split()[0].split('/'):
        s = ''
        for ch in row:
            s += '.' * int(ch) if ch.isdigit() else ch
        rows.append(s)
    same = sum(a == b for r1, r2 in zip(rows, scr) for a, b in zip(r1, r2))
    flip = sum(a == b for r1, r2 in zip([r[::-1] for r in rows[::-1]], scr) for a, b in zip(r1, r2))
    return flip > same


def main(v, frame_dir, pick_dir, out_dir):
    pick = json.load(open(os.path.join(pick_dir, v + '.json')))
    tl = {round(float(e['t']), 1): e for e in pick.get('timeline', []) if isinstance(e, dict) and 't' in e}
    out = []
    d = os.path.join(frame_dir, v)
    for f in sorted(os.listdir(d), key=lambda s: float(s[:-4]) if s[:-4].replace('.', '').isdigit() else 0):
        if not f.endswith('.jpg'):
            continue
        t = float(f[:-4]); e = tl.get(round(t, 1)) or {}
        if e.get('kind') == 'other-game':
            continue
        fl = flipped_of(e)
        if fl is None:
            fl = bool(pick.get('flipped', 0) > pick.get('notFlipped', 0))
        o, red, cy = masks(os.path.join(d, f))
        arr = arrows(o)
        mk = {'red': [], 'cyan': []}
        for r in range(8):
            for c in range(8):
                if red[r * S:(r + 1) * S, c * S:(c + 1) * S].mean() > 0.45:
                    mk['red'].append(name((r, c), fl))
                if cy[r * S:(r + 1) * S, c * S:(c + 1) * S].mean() > 0.45:
                    mk['cyan'].append(name((r, c), fl))
        if arr or mk['red'] or mk['cyan']:
            out.append({'t': t, 'fen': e.get('fen'), 'flipped': fl,
                        'arrows': [[name(a, fl), name(b, fl)] for a, b in arr], 'marks': mk})
    os.makedirs(out_dir, exist_ok=True)
    json.dump(out, open(os.path.join(out_dir, v + '.json'), 'w'))
    print(v, len(out), 'frames with arrows/marks', sum(len(x['arrows']) for x in out), 'arrows')


if __name__ == '__main__':
    main(*sys.argv[1:5])
