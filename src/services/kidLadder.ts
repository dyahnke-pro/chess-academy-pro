// THE KID LADDER (PLAN-KIDS-PERSONA.md, build items 1–2, David 2026-12-17):
// the same ladder as the main coach — try first, a hint after the first miss,
// Show me after the second, the answer only on a tap — in kid words. Pure:
// chess.js only, no engine, no model (kids non-negotiables 1, 2, 17).
//   - No notation, ever (rule 6): piece names, never a square or a SAN.
//   - One short sentence: ≤ 8 words (the app knows no age, so the plan's
//     youngest band is the default).
//   - SHOW, THEN SAY: every line comes with the squares to light, and the line
//     only names what is lit.
//   - Three habits, FIXED words, in the Steps order (mate last): is my piece
//     safe? / can I take something for free? / does the king have a way out?
//   - Praise is about what the child DID (a process), never about the child,
//     never overblown; at most once per habit in a sitting.
import { Chess, type Square } from 'chess.js';
import { legalSeeGain } from './positionReadingService';

export type KidHabit = 'safe' | 'free' | 'king';
/** The fixed habit words — repetition builds the habit; never rotated. */
export const KID_HABIT_LINE: Record<KidHabit, string> = {
  safe: 'Is my piece safe?',
  free: 'Can I take something and lose nothing back?',
  king: 'Does the king have a way out?',
};
/** The process praise for holding each habit: what the child did. */
export const KID_PRAISE_LINE: Record<KidHabit, string> = {
  safe: 'You checked if your piece was safe.',
  free: 'You looked for a free capture.',
  king: 'You checked where the king could go.',
};
export const KID_WORD_LIMIT = 8;
const PIECE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export interface KidStep { text: string; light: string[] }

/** The habit a move exercises, read off the board: a mate is the king's way
 *  out (last, as the Steps method orders it); a capture that wins material
 *  is a free capture (a trade is not); a
 *  move that takes an ATTACKED piece to a square where it is not attacked is
 *  "is my piece safe?". Any other move poses no habit (null): a quiet
 *  developing move is not a piece being saved, and the hint never asks a
 *  question the board did not pose. Null too when the move does not play. */
export function kidHabitFor(fen: string, solve: { from: string; to: string; promotion?: string }): KidHabit | null {
  try {
    const c = new Chess(fen);
    const me = c.turn();
    const them = me === 'w' ? 'b' : 'w';
    const wasAttacked = c.isAttacked(solve.from as Square, them);
    // FREE only when the capture wins material: the exchange on the square
    // comes out ahead, or nothing of theirs guarded the piece (comb 15) — a
    // trade is not "something for free".
    const target = solve.to as Square;
    const guarded = !!c.get(target) && c.isAttacked(target, them);
    const seeGain = legalSeeGain(fen, target);
    const m = c.move({ from: solve.from as Square, to: target, promotion: solve.promotion });
    if (!m) return null;
    if (c.isCheckmate()) return 'king';
    if (m.captured && (seeGain > 0 || !guarded)) return 'free';
    if (wasAttacked && !c.isAttacked(m.to, them)) return 'safe';
    return null;
  } catch { return null; }
}

/** The hint when the move poses no habit: the piece is lit, and the line says
 *  only that (true by construction). */
export const KID_LOOK_LINE = 'Look at this piece.';

/** The hint after the FIRST miss: the piece that wins lights up, and its
 *  habit is asked in fixed words (or, with no habit posed, the piece is only
 *  pointed at). Names no square and no move. Null when the move does not play. */
export function kidHint(fen: string, solve: { from: string; to: string; promotion?: string }): KidStep | null {
  if (!kidSolveIsLegal(fen, solve)) return null;
  const habit = kidHabitFor(fen, solve);
  return { text: habit ? KID_HABIT_LINE[habit] : KID_LOOK_LINE, light: [solve.from] };
}

function kidSolveIsLegal(fen: string, solve: { from: string; to: string; promotion?: string }): boolean {
  try { return !!new Chess(fen).move({ from: solve.from as Square, to: solve.to as Square, promotion: solve.promotion }); } catch { return false; }
}

/** A scripted move (SAN) as the ladder's from/to, read by chess.js on the
 *  board it is played from. Null when it does not play there. */
export function kidSolveOf(fen: string, san: string): { from: string; to: string; promotion?: string } | null {
  try {
    const m = new Chess(fen).move(san);
    return { from: m.from, to: m.to, ...(m.promotion ? { promotion: m.promotion } : {}) };
  } catch { return null; }
}

/** Show me, after the SECOND miss and only on the child's tap: the move is
 *  shown on the board (its two squares lit) and said in piece words — the
 *  piece that moves and, for a capture, what it takes. */
export function kidShowMe(fen: string, solve: { from: string; to: string; promotion?: string }): KidStep | null {
  try {
    const c = new Chess(fen);
    const m = c.move({ from: solve.from as Square, to: solve.to as Square, promotion: solve.promotion });
    if (!m) return null;
    const mover = PIECE[m.piece];
    const text = c.isCheckmate() ? `Your ${mover} goes here. Checkmate!`
      : m.captured ? `Your ${mover} takes the ${PIECE[m.captured]}.`
      : `Your ${mover} moves here.`;
    return { text, light: [m.from, m.to] };
  } catch { return null; }
}

/** Process praise when the child solved it on the FIRST try, unprompted, for
 *  a habit not yet praised this sitting. Null otherwise (no filler praise). */
export function kidPraise(fen: string, solve: { from: string; to: string; promotion?: string }, firstTry: boolean, praised: ReadonlySet<KidHabit>): { habit: KidHabit; text: string } | null {
  if (!firstTry) return null;
  const habit = kidHabitFor(fen, solve);
  if (!habit || praised.has(habit)) return null;
  return { habit, text: KID_PRAISE_LINE[habit] };
}

/** THE KID LADDER ON THE RECORD (PLAN-KIDS-PERSONA, David 2026-12-17: "kid
 *  keeps same record as main, it will show their progression"). Each habit
 *  is the main coach's own skill, so the child's hold rate carries into the
 *  main coach when they move up. One table: a new habit fails to compile
 *  until it names its skill. */
export const KID_HABIT_TAG: Record<KidHabit, 'hung-material' | 'missed-your-free-piece' | 'missed-your-mate'> = {
  safe: 'hung-material',
  free: 'missed-your-free-piece',
  king: 'missed-your-mate',
};

/** How a kid puzzle ends on the record, by the main coach's own rule
 *  (`mistakeLadder.ladderOutcome`): found unaided = held; found after the hint
 *  = prompted (counts neither way); Show me, or out of tries = a miss. */
export function kidLadderOutcome(end: { solved: boolean; misses: number; showedMe: boolean }): { outcome: 'held' | 'broken'; prompted: boolean } {
  if (end.solved && !end.showedMe) return end.misses === 0 ? { outcome: 'held', prompted: false } : { outcome: 'held', prompted: true };
  return { outcome: 'broken', prompted: false };
}
