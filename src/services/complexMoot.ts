// THE WEAKENED COLOUR THAT DOES NOT MATTER (his "g6 weakens the dark squares,
// irrelevant without an enemy dark bishop"): a pawn move leaves two or more
// squares around its own king, of one colour, that no pawn of the mover can
// guard any more — and the other side has no bishop of that colour to use
// them. The holes are `findWeakSquares`'; this read adds only that the other
// side has no bishop of their colour (the inverse of `findColorComplexWeakness`).
// Data only; `teachingSentence` words it.
import { Chess, type Color } from 'chess.js';
import { findWeakSquares } from './positionReadingService';

export interface ComplexMoot {
  mover: Color;
  colour: 'light' | 'dark';
  /** The squares the pawn stopped guarding that no pawn of the mover can guard now. */
  squares: string[];
}

const colourOf = (sq: string): 'light' | 'dark' => ((sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 0 ? 'light' : 'dark');

export function complexMoot(fenBefore: string, san: string): ComplexMoot | null {
  let after: Chess;
  let mv: ReturnType<Chess['move']>;
  try { after = new Chess(fenBefore); mv = after.move(san); } catch { return null; }
  if (mv.piece !== 'p' || mv.captured) return null;
  const mover = mv.color;
  const them: Color = mover === 'w' ? 'b' : 'w';
  const king = after.board().flat().find((x) => x?.type === 'k' && x.color === mover)?.square;
  if (!king) return null;
  const dir = mover === 'w' ? 1 : -1;
  const f = mv.from.charCodeAt(0) - 97; const r = Number(mv.from[1]);
  const guarded = [-1, 1].map((df) => `${String.fromCharCode(97 + f + df)}${r + dir}`).filter((s) => /^[a-h][1-8]$/.test(s));
  const near = (s: string): boolean => Math.abs(s.charCodeAt(0) - king.charCodeAt(0)) <= 2 && Math.abs(Number(s[1]) - Number(king[1])) <= 2;
  // The holes are the one hole read's (`findWeakSquares`): squares no pawn of
  // the mover can ever guard, new after the move.
  const holesOf = (fen: string): Set<string> => { const h = findWeakSquares(fen); return new Set(mover === 'w' ? h.white : h.black); };
  const was = holesOf(fenBefore); const now = holesOf(after.fen());
  const lost = guarded.filter((s) => near(s) && now.has(s) && !was.has(s));
  if (lost.length < 2 || colourOf(lost[0]) !== colourOf(lost[1])) return null;
  const colour = colourOf(lost[0]);
  const theirBishops = after.board().flat().filter((x) => x?.type === 'b' && x.color === them && colourOf(x.square) === colour);
  if (theirBishops.length > 0) return null;
  return { mover, colour, squares: lost };
}
