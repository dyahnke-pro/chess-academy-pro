// THE KNIGHT IN FRONT OF ITS OWN C-PAWN (Danya video 6, Nc3 in the Moscow):
// a knight developed to c3 (c6) while its c-pawn is still at home and its
// d-pawn has not moved takes c3 (c6) from that pawn, so the pawn pair
// c3-and-d4 (…c6-and-…d5) is off for as long as the knight stays: d4 can only
// come with no pawn behind it to retake. Read only where the other side has a
// pawn already bearing on that centre square (its c- or e-pawn), so the
// support was what the push needed. Board only (chess.js); both seats.
import { Chess, type Square } from 'chess.js';

export interface CPawnShut {
  /** The knight's new square (c3 / c6). */
  knight: string;
  /** The c-pawn it shuts in (c2 / c7) and the square it can no longer take. */
  pawn: string;
  shutSquare: string;
  /** The d-pawn's push the c-pawn would have backed (d4 / d5). */
  push: string;
  /** The other side's pawn already on that centre square's guard (c5 / e5 …). */
  contester: string;
}

export function cPawnShut(fenBefore: string, san: string): CPawnShut | null {
  const c = new Chess(fenBefore);
  let m;
  try { m = c.move(san); } catch { return null; }
  if (!m || m.piece !== 'n' || m.captured) return null;
  const white = m.color === 'w';
  const home = white ? 'b1' : 'b8';
  const knightTo = white ? 'c3' : 'c6';
  if (m.from !== home || m.to !== knightTo) return null;
  const at = (sq: string) => c.get(sq as Square);
  const pawnHome = white ? 'c2' : 'c7';
  const dHome = white ? 'd2' : 'd7';
  const p = at(pawnHome); const d = at(dHome);
  if (!p || p.type !== 'p' || p.color !== m.color) return null;
  if (!d || d.type !== 'p' || d.color !== m.color) return null;
  const push = white ? 'd4' : 'd5';
  // The other side's pawn on the square's guard (c5/e5 for d4; c4/e4 for d5).
  const them = white ? 'b' : 'w';
  const guards = white ? ['c5', 'e5'] : ['c4', 'e4'];
  const contester = guards.find((s) => { const q = at(s); return !!q && q.type === 'p' && q.color === them; });
  if (!contester) return null;
  return { knight: knightTo, pawn: pawnHome, shutSquare: white ? 'c3' : 'c6', push, contester };
}

export const cPawnShutSquares = (x: CPawnShut): string[] => [x.knight, x.pawn, x.push, x.contester];
