// knightVsKnight — THE BETTER KNIGHT IN A KNIGHT ENDING (Danya build, 2026-12-07).
//
// His "in the knight ending Black's knight is far better than White's": with
// only the kings, one knight each and pawns, the knights are compared by where
// they can go — one with five safe squares or more against one with two or
// fewer. Existing reads do not cover it: `findPieceQuality` notes one piece at
// a time (a rim knight, an outpost), `conceptEngine` and `pushOrHold` say what
// a knight ending is about in general. None compares the two knights.
//
// chess.js and the legal exchange only. A square counts for a knight when it
// can move there (the board as if its side were to move) and the other side's
// legal exchange there wins nothing.
import { Chess, type Color, type Square } from 'chess.js';
import { asIfToMove, legalSeeGainFor } from './positionReadingService';

export interface KnightVsKnight { better: Color; good: Square; bad: Square; goodSquares: number; badSquares: number }

const GOOD = 5;
const BAD = 2;

function safeSquares(fen: string, side: Color, from: Square): number {
  const f = asIfToMove(fen, side);
  if (!f) return -1;
  const c = new Chess(f);
  let n = 0;
  for (const m of c.moves({ square: from, verbose: true })) {
    const a = new Chess(f);
    a.move(m.san);
    if (legalSeeGainFor(a.fen(), m.to, side === 'w' ? 'b' : 'w') <= 0) n += 1;
  }
  return n;
}

export function knightVsKnight(fen: string): KnightVsKnight | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const pieces = c.board().flat().filter((p): p is NonNullable<typeof p> => !!p);
  if (pieces.some((p) => p.type !== 'k' && p.type !== 'n' && p.type !== 'p')) return null;
  const wn = pieces.filter((p) => p.type === 'n' && p.color === 'w');
  const bn = pieces.filter((p) => p.type === 'n' && p.color === 'b');
  if (wn.length !== 1 || bn.length !== 1) return null;
  const w = safeSquares(fen, 'w', wn[0].square);
  const b = safeSquares(fen, 'b', bn[0].square);
  if (w < 0 || b < 0) return null;
  if (w >= GOOD && b <= BAD) return { better: 'w', good: wn[0].square, bad: bn[0].square, goodSquares: w, badSquares: b };
  if (b >= GOOD && w <= BAD) return { better: 'b', good: bn[0].square, bad: wn[0].square, goodSquares: b, badSquares: w };
  return null;
}
