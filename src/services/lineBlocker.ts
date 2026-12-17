// THE PIECE TIED TO A BLOCK (mirror PmStO-m1Eu4 #53, his "White's knight is
// tied to c3"): a rook or queen of `side` looks down a line at a unit of the
// other side, and exactly one piece of theirs (not a pawn, not the king)
// stands between. With that piece gone, the capture wins material on the
// legal exchange count; so the piece is tied to its square — if it moves,
// the unit falls. Board facts only (chess.js and the legal exchange); the
// renderer words it. One per side, the first slider by square.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';

export interface LineBlocker {
  side: Color;
  slider: { piece: PieceSymbol; square: Square };
  blocker: { piece: PieceSymbol; square: Square };
  target: { piece: PieceSymbol; square: Square };
}

const DIRS: Record<'r' | 'b', ReadonlyArray<readonly [number, number]>> = {
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
};

export function lineBlocker(fen: string, side: Color): LineBlocker | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck()) return null;
  const them: Color = side === 'w' ? 'b' : 'w';
  const sq = (f: number, r: number): Square => `${String.fromCharCode(97 + f)}${r + 1}` as Square;
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color !== side || (p.type !== 'r' && p.type !== 'q')) continue;
    const dirs = p.type === 'r' ? DIRS.r : [...DIRS.r, ...DIRS.b];
    for (const [df, dr] of dirs) {
      let f = p.square.charCodeAt(0) - 97 + df; let r = Number(p.square[1]) - 1 + dr;
      let blocker: { piece: PieceSymbol; square: Square } | null = null;
      while (f >= 0 && f < 8 && r >= 0 && r < 8) {
        const s = sq(f, r); const x = c.get(s);
        if (x) {
          if (!blocker) {
            if (x.color !== them || x.type === 'p' || x.type === 'k') break;
            blocker = { piece: x.type, square: s };
          } else {
            if (x.color !== them || x.type === 'k') break;
            // the blocker must be free to move (else nothing is "tied")
            const parts = fen.split(' '); parts[1] = them; parts[3] = '-';
            let tm: Chess;
            try { tm = new Chess(parts.join(' ')); } catch { break; }
            if (tm.inCheck() || tm.moves({ square: blocker.square }).length === 0) break;
            // a blocker that can take the slider is not tied, it is a trade on offer
            if (tm.moves({ square: blocker.square, verbose: true }).some((m) => m.to === p.square)) break;
            // Safe now, with the blocker in place …
            const now = fen.split(' '); now[1] = side; now[3] = '-';
            let g0: number;
            try { g0 = legalSeeGainFor(now.join(' '), s, side); } catch { break; }
            if (g0 > 0) break;
            // … and with the blocker gone, taking the unit wins material.
            const without = new Chess(fen);
            without.remove(blocker.square);
            const w2 = without.fen().split(' '); w2[1] = side; w2[3] = '-';
            let g: number;
            try { g = legalSeeGainFor(w2.join(' '), s, side); } catch { break; }
            if (g > 0) return { side, slider: { piece: p.type, square: p.square }, blocker, target: { piece: x.type, square: s } };
            break;
          }
        }
        f += df; r += dr;
      }
    }
  }
  return null;
}
