"""Read which squares hold a white piece, a black piece or nothing from a video frame
(chess.com board at x 560-1280, y 0-720 on a 1280x720 frame), and pick the candidate
position that matches it best, in either orientation.  Used to put each gold idea on
the board actually on screen when he says it (2026-12-07)."""
import sys, json, chess
from PIL import Image

def read_squares(path, box=(560, 0, 1280, 720)):
    im = Image.open(path).convert('RGB')
    if im.size != (1280, 720):
        im = im.resize((1280, 720))
    x0, y0, x1, y1 = box
    s = (x1 - x0) / 8
    grid = []
    for r in range(8):
        row = []
        for c in range(8):
            sx, sy = int(x0 + c * s), int(y0 + r * s)
            sq = im.crop((sx, sy, int(sx + s), int(sy + s)))
            px = list(sq.getdata())
            n = len(px)
            # the square's own colour: the median of its border ring
            ring = [sq.getpixel((i, j)) for i in range(4, int(s) - 4, 6) for j in (4, int(s) - 5)]
            ring += [sq.getpixel((j, i)) for i in range(4, int(s) - 4, 6) for j in (4, int(s) - 5)]
            bg = tuple(sorted(p[k] for p in ring)[len(ring) // 2] for k in range(3))
            lum = lambda p: .3 * p[0] + .59 * p[1] + .11 * p[2]
            def far(p): return sum(abs(p[k] - bg[k]) for k in range(3)) > 90
            S = int(s)
            core = [sq.getpixel((i, j)) for i in range(int(S * .2), int(S * .8), 2) for j in range(int(S * .15), int(S * .85), 2)]
            mid = [sq.getpixel((i, j)) for i in range(int(S * .35), int(S * .65), 2) for j in range(int(S * .45), int(S * .75), 2)]
            m = len(core)
            dark = sum(1 for p in core if lum(p) < 60) / m
            # grey/cream only: his orange analysis arrows are bright but saturated
            light_far = sum(1 for p in core if far(p) and lum(p) > 170 and max(p) - min(p) < 60) / m
            middark = sum(1 for p in mid if lum(p) < 70) / len(mid)
            # Video colour grading makes the white pieces the same cream as the light
            # squares, so a white piece on a light square shows only its dark outline;
            # a black piece is dark through its middle.
            if lum(bg) > 170:
                v = 'B' if middark > .4 else 'W' if dark > .04 else '.'
            else:
                v = 'W' if light_far > .12 else 'B' if middark > .4 else '.'
            row.append(v)
        grid.append(row)
    return grid

def fen_grid(fen, flip):
    b = chess.Board(fen)
    g = []
    for r in range(8):
        row = []
        for c in range(8):
            f, rk = (7 - c, r) if flip else (c, 7 - r)
            p = b.piece_at(chess.square(f, rk))
            row.append('.' if p is None else 'W' if p.color else 'B')
        g.append(row)
    return g

def score(grid, fen, flip):
    fg = fen_grid(fen, flip)
    return sum(grid[r][c] == fg[r][c] for r in range(8) for c in range(8))

def best(grid, fens):
    """[(score, fen, flip)] best first."""
    out = []
    for f in fens:
        for flip in (False, True):
            out.append((score(grid, f, flip), f, flip))
    out.sort(key=lambda x: -x[0])
    return out

if __name__ == '__main__':
    g = read_squares(sys.argv[1])
    print('\n'.join(''.join(r) for r in g))
