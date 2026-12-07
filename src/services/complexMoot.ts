// THE WEAKENED COLOUR THAT DOES NOT MATTER (his "g6 weakens the dark squares,
// irrelevant without an enemy dark bishop"): a pawn move leaves two or more
// squares around its own king, of one colour, that no pawn of the mover can
// guard any more — and the other side has no bishop of that colour to use
// them. Pure (chess.js). Data only; `teachingSentence` words it.
import { Chess, type Color, type Square } from 'chess.js';

export interface ComplexMoot {
  mover: Color;
  colour: 'light' | 'dark';
  /** The squares the pawn stopped guarding that no pawn of the mover can guard now. */
  squares: string[];
}

const colourOf = (sq: string): 'light' | 'dark' => ((sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 0 ? 'light' : 'dark');

/** Squares a pawn of `side` could ever guard: some own pawn on an adjacent
 *  file stands behind it (can still advance to guard it). */
function pawnCanGuard(c: Chess, side: Color, sq: string): boolean {
  const f = sq.charCodeAt(0) - 97; const r = Number(sq[1]);
  for (const df of [-1, 1]) {
    const pf = f + df;
    if (pf < 0 || pf > 7) continue;
    for (let pr = 1; pr <= 8; pr++) {
      const behind = side === 'w' ? pr < r : pr > r;
      if (!behind) continue;
      const p = c.get(`${String.fromCharCode(97 + pf)}${pr}` as Square);
      if (p && p.type === 'p' && p.color === side) return true;
    }
  }
  return false;
}

export function complexMoot(fenBefore: string, san: string): ComplexMoot | null {
  let before: Chess; let after: Chess;
  let mv: ReturnType<Chess['move']>;
  try { before = new Chess(fenBefore); after = new Chess(fenBefore); mv = after.move(san); } catch { return null; }
  if (mv.piece !== 'p' || mv.captured) return null;
  const mover = mv.color;
  const them: Color = mover === 'w' ? 'b' : 'w';
  const king = after.board().flat().find((x) => x?.type === 'k' && x.color === mover)?.square;
  if (!king) return null;
  const dir = mover === 'w' ? 1 : -1;
  const f = mv.from.charCodeAt(0) - 97; const r = Number(mv.from[1]);
  const guarded = [-1, 1].map((df) => `${String.fromCharCode(97 + f + df)}${r + dir}`).filter((s) => /^[a-h][1-8]$/.test(s));
  const near = (s: string): boolean => Math.abs(s.charCodeAt(0) - king.charCodeAt(0)) <= 2 && Math.abs(Number(s[1]) - Number(king[1])) <= 2;
  const lost = guarded.filter((s) => near(s) && pawnCanGuard(before, mover, s) && !pawnCanGuard(after, mover, s));
  if (lost.length < 2 || colourOf(lost[0]) !== colourOf(lost[1])) return null;
  const colour = colourOf(lost[0]);
  const theirBishops = after.board().flat().filter((x) => x?.type === 'b' && x.color === them && colourOf(x.square) === colour);
  if (theirBishops.length > 0) return null;
  return { mover, colour, squares: lost };
}
