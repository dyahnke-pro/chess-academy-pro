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

export type KidHabit = 'safe' | 'free' | 'king';
/** The fixed habit words — repetition builds the habit; never rotated. */
export const KID_HABIT_LINE: Record<KidHabit, string> = {
  safe: 'Is my piece safe?',
  free: 'Can I take something for free?',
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

/** The habit a puzzle's answer exercises: a mate is the king's way out
 *  (last, as the Steps method orders it); a capture is a free capture; any
 *  other move saves a piece. Null when the move does not play on the board. */
export function kidHabitFor(fen: string, solve: { from: string; to: string; promotion?: string }): KidHabit | null {
  try {
    const c = new Chess(fen);
    const m = c.move({ from: solve.from as Square, to: solve.to as Square, promotion: solve.promotion });
    if (!m) return null;
    if (c.isCheckmate()) return 'king';
    if (m.captured) return 'free';
    return 'safe';
  } catch { return null; }
}

/** The hint after the FIRST miss: the piece that wins lights up, and the
 *  habit is asked in its fixed words. Names no square and no move. */
export function kidHint(fen: string, solve: { from: string; to: string; promotion?: string }): KidStep | null {
  const habit = kidHabitFor(fen, solve);
  if (!habit) return null;
  return { text: KID_HABIT_LINE[habit], light: [solve.from] };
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
