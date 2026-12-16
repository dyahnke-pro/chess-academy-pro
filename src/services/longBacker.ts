// THE PIECE THAT STOOD WAITING (mirror 26ZXZEiudhA #159): a capture that only
// works because a bishop put on its square long before still covers the
// square — the move that placed it is what decided the game. Read over the
// whole game (chess.js only): the capture lands on a square the other side
// guards, the capturer is worth more than what it takes or it gives check,
// and a bishop of the capturer's side that has not moved for ten plies or
// more covers the square after it.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

export interface LongBacker {
  /** Index of the capture in the game (0-based ply). */
  at: number;
  side: Color;
  /** The capture, as played (SAN). */
  capture: string;
  square: Square;
  bishop: Square;
  /** The move that put the bishop there (SAN) and its index. */
  placed: string;
  placedAt: number;
}

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const MIN_WAIT_PLIES = 10;

export function longBackers(sans: readonly string[]): LongBacker[] {
  const b = new Chess();
  /** For each square, the ply its current piece arrived (moved onto it). */
  const arrived = new Map<string, { at: number; san: string }>();
  const out: LongBacker[] = [];
  for (let i = 0; i < sans.length; i += 1) {
    let m;
    try { m = b.move(sans[i]); } catch { break; }
    arrived.delete(m.from);
    arrived.set(m.to, { at: i, san: m.san });
    if (m.flags.includes('k')) { arrived.set(m.color === 'w' ? 'f1' : 'f8', { at: i, san: m.san }); arrived.delete(m.color === 'w' ? 'h1' : 'h8'); }
    if (m.flags.includes('q')) { arrived.set(m.color === 'w' ? 'd1' : 'd8', { at: i, san: m.san }); arrived.delete(m.color === 'w' ? 'a1' : 'a8'); }
    if (!m.captured) continue;
    const them: Color = m.color === 'w' ? 'b' : 'w';
    const guarded = b.attackers(m.to as Square, them).length > 0;
    if (!guarded || !(VALUE[m.piece] > VALUE[m.captured] || b.inCheck())) continue;
    for (const sq of b.attackers(m.to as Square, m.color)) {
      const p = b.get(sq);
      if (!p || p.type !== 'b') continue;
      const a = arrived.get(sq);
      if (!a || i - a.at < MIN_WAIT_PLIES) continue;
      out.push({ at: i, side: m.color, capture: m.san, square: m.to as Square, bishop: sq, placed: a.san, placedAt: a.at });
      break;
    }
  }
  return out;
}
