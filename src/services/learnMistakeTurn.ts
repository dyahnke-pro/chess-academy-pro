// THE LEARN MISTAKE TURN (WO-LEARN-MISTAKES-ONLY, Phase 2 step 5).
//
// Learn speaks only after the student has played, only on a mistake by either
// side (`mistakeLesson`), and — the one exception — one line on a real
// decision the student found while that skill is red or grey. This module is
// the bridge from the page's engine reads to the lesson: the one error
// computer (`errorWhy`) reads the cause, `composeMistakeLesson` words it.
//
// Both seats go through the same door with the same reads:
//   - THEIR mistake (the coach's move) is said after the student's reply, so
//     the student's actual reply is known (`studentReplySan`) and no move the
//     student could still play is named;
//   - YOUR mistake is said with your move, after their lesson when there is
//     one (`seatLed`: yours then opens on "Your…").
// PURE: no Dexie, no engine. The page passes the reads it already has.
import { Chess } from 'chess.js';
import { errorWhy, secondReadsOf, type PriorMove } from './inaccuracyCall';
import { composeGoodDecision, composeMistakeLesson, NEW_GAME_MEMORY, nextGameMemory, withStems, type MistakeGameMemory, type MistakeLesson } from './mistakeLesson';
import { mateContext } from '../utils/mateContext';
import { lineProofFromUci, type Proof } from './proof';
import { lineSeatAt } from '../utils/andList';
import { BLUNDER_CP, DECIDED_EVAL_CP, INACCURACY_CP, MISTAKE_CP, type SpokenGradeLabel } from './engineConstants';
import { holdState, type HoldRecord } from './holdRate';
import { correctionTurnText, mistakeLadder, rungOf, type MistakeLadder } from './mistakeLadder';
import type { LadderState } from './coachDecisionEvents';
import type { HabitNeed } from './methodBeat';
import { decisionWhy, type ContestedBar, type WhyResult } from './whyUnit';

/** The slice of an engine read the turn uses. */
export interface TurnRead {
  isMate: boolean;
  mateIn: number | null;
  evaluation: number;
  topLines?: ReadonlyArray<{ evaluation: number; mate?: number | null; moves: string[]; earlier?: { moves: string[] } | null }>;
}

export interface LearnMistakeInput {
  /** Whose move: the student's own, or the opponent's. */
  seat: 'you' | 'them';
  fenBefore: string;
  playedSan: string;
  moverColor: 'white' | 'black';
  /** The read of the board the move was played from, and of the board after. */
  before: TurnRead;
  after: TurnRead;
  /** What the move cost the mover (the one price), or null when unpriced. */
  costCp: number | null;
  bestSan: string | null;
  priorMove: PriorMove;
  /** On the student's move: their reply as played, once it is on the board. */
  theirReplySan: string | null;
  /** On their move: the student's reply as played. */
  studentReplySan: string | null;
  holdOf: (tag: string) => HoldRecord | undefined;
  memory: MistakeGameMemory;
  ply: number;
  /** Their lesson leads this turn. */
  seatLed: boolean;
  /** REQUIRED — this student's habit standing (`habitNeedFrom`): the ladder's
   *  closing habit is not re-taught where the record says it is held. */
  habitNeed: HabitNeed;
  /** REQUIRED: the student's contested bar (`learnContestedBar`). */
  bar: ContestedBar;
}

/** THE CONTESTED BAR, as Learn reads the record: the rating, and the one hold
 *  rate of `botched-conversion` (raise-only; never posed reads grey). */
export function learnContestedBar(rating: number, holdOf: (tag: string) => HoldRecord | undefined): ContestedBar {
  return { rating, conversion: holdState(holdOf('botched-conversion')) };
}

/** The grade a cost carries. */
export function gradeOfCost(costCp: number | null): SpokenGradeLabel {
  const c = costCp ?? 0;
  return c >= BLUNDER_CP ? 'blunder' : c >= MISTAKE_CP ? 'mistake' : 'inaccuracy';
}

/** THE MISTAKE TURN: errorWhy's cause, worded by the one recipe table, with
 *  the proof the line gives (marked on the board). */
export function learnMistakeTurn(i: LearnMistakeInput): MistakeLesson & { proof: Proof | null; ladder: MistakeLadder | null } {
  const sign = i.moverColor === 'white' ? 1 : -1;
  const bestLineUci = i.before.topLines?.[0]?.moves ?? [];
  const replyLineUci = i.after.topLines?.[0]?.moves ?? [];
  const errorArgs = {
    secondReads: secondReadsOf(i.before, i.after),
    costCp: i.costCp,
    fenBefore: i.fenBefore,
    playedSan: i.playedSan,
    moverColor: i.moverColor,
    bestSan: i.bestSan,
    bestLineUci,
    replyLineUci,
    replySan: i.seat === 'you' ? i.theirReplySan : null,
    ...mateContext(i.before, i.after, i.moverColor),
    quality: gradeOfCost(i.costCp),
    priorMove: i.priorMove,
  };
  const ew = errorWhy({ ...errorArgs, namesBetterMove: false });
  const evalBeforeCp = i.before.isMate
    ? (i.before.mateIn !== null && i.before.mateIn * sign > 0 ? 100_000 : -100_000)
    : i.before.evaluation * sign;
  const out = composeMistakeLesson({
    ew, fenBefore: i.fenBefore, playedSan: i.playedSan, replyLineUci, bestSan: i.bestSan, bestLineUci,
    seat: i.seat, costCp: i.costCp, evalBeforeCp, surface: 'learn', holdOf: i.holdOf, ply: i.ply, memory: i.memory,
    theirReplySan: i.seat === 'you' ? i.theirReplySan : null,
    studentReplySan: i.seat === 'them' ? i.studentReplySan : null,
    seatLed: i.seatLed,
  });
  // THE LADDER (COACH-PERSONA §4): the student's own mistake is said as rungs
  // 0–1, its kind and its habit; the better move's job, the cue and the answer
  // wait for the student's taps.
  // A DECIDED GAME IS QUIET ONLY WHILE IT STAYS DECIDED: a mistake that threw
  // the decision away (a free queen walked past) is the biggest lesson there is
  // (COACH-PERSONA §4, both directions).
  const evalAfterCp = i.after.isMate ? (i.after.mateIn !== null && i.after.mateIn * sign > 0 ? 100_000 : -100_000) : i.after.evaluation * sign;
  const threwDecision = out.silentWhy === 'decided-game' && Math.abs(evalAfterCp) < DECIDED_EVAL_CP;
  const ladder = i.seat === 'you' && (out.silentWhy !== 'decided-game' || threwDecision) && out.silentWhy !== 'below-floor'
    ? mistakeLadder({ errorArgs, ew, lesson: out, priorMove: i.priorMove, candidateUci: (i.before.topLines ?? []).map((l) => l.moves[0]).filter((u): u is string => !!u), habitNeed: i.habitNeed,
      standing: { evalCpWhitePov: i.before.isMate ? (i.before.mateIn !== null && i.before.mateIn > 0 ? 2000 : -2000) : i.before.evaluation, wdl: null, bar: i.bar },
      reads: (i.before.topLines ?? []).map((l) => ({ evaluation: l.evaluation, mate: l.mate ?? null, moves: l.moves })) })
    : null;
  const text = ladder ? correctionTurnText(ladder) : out.text;
  // The line the turn is marked with: the why unit's proof when it holds (the
  // line its cause is read on), else the error computer's.
  const unitProof = ladder?.why.unit ? { fen: ladder.why.unit.proof.fen, uci: ladder.why.unit.proof.uci } : null;
  return { ...out, text, ladder, proof: text ? proofOf(i, unitProof ?? ew.allowedReasonLine ?? ew.missedReasonLine ?? null) : null };
}

/** The line the lesson rests on, from the student's seat. */
function proofOf(i: LearnMistakeInput, line: { fen: string; uci: readonly string[] } | null): Proof | null {
  const mover = i.moverColor === 'white' ? 'w' : 'b';
  const student = i.seat === 'you' ? mover : (mover === 'w' ? 'b' : 'w');
  const l = line ?? (() => {
    const reply = i.after.topLines?.[0]?.moves ?? [];
    try { const c = new Chess(i.fenBefore); return c.move(i.playedSan) && reply.length ? { fen: c.fen(), uci: reply } : null; } catch { return null; }
  })();
  return l ? lineProofFromUci(l.fen, l.uci, lineSeatAt(l.fen, student)) : null;
}

/** THE LADDER'S STATE ON THE DOOR'S TAG (`LearnTurnTag.ladder`): built only
 *  when it has a rung-1 line — what the move allowed — so the correction's
 *  slots are the ladder's; else `none`, and the door's own lanes speak. */
export function ladderState(l: MistakeLadder | null): LadderState {
  return l !== null && rungOf(l, 1) !== null ? 'built' : 'none';
}

/** Is a cost a fault (an inaccuracy or worse)? */
export function isFault(costCp: number | null): boolean {
  return costCp !== null && costCp >= INACCURACY_CP;
}

/** THE GOOD DECISION: a sound move of the student's at a real decision, while
 *  the skill is red or grey. Never while the focus owns the move. */
export function learnGoodDecision(i: {
  fenBefore: string; playedSan: string; before: TurnRead; holdOf: (tag: string) => HoldRecord | undefined;
  memory: MistakeGameMemory; ply: number; priorMove: PriorMove; seatLed: boolean; focusOwnsMove: boolean;
}): ReturnType<typeof composeGoodDecision> {
  if (i.focusOwnsMove) return null;
  const lines = (i.before.topLines ?? []).map((l) => ({ evaluation: l.evaluation, mate: l.mate ?? null, moves: l.moves }));
  if (lines.length < 2) return null;
  return composeGoodDecision({ fenBefore: i.fenBefore, playedSan: i.playedSan, lines, holdOf: i.holdOf, ply: i.ply, memory: i.memory, priorMove: i.priorMove, seatLed: i.seatLed });
}

/** THE PENDING LESSON of their last move, waiting for the student's reply. */
export type PendingTheirMistake = Omit<LearnMistakeInput, 'seat' | 'theirReplySan' | 'studentReplySan' | 'holdOf' | 'memory' | 'seatLed' | 'habitNeed' | 'bar'> & { fenAfter: string };

/** THE LEARN TURN, whole: their mistake (the coach's last move, said after the
 *  student's reply), then the student's own, or one good-decision line — and
 *  the game's mistake memory carried through all three. The one door the Learn
 *  page asks; the memory rules (`nextGameMemory`, `withStems`) stay here. */
/** THE TURN'S DECISION WHY (fix C), computed once when the move is graded: a
 *  real decision answered well (`decision`), not a move the focus owns. Its
 *  state rides the door's tag (`LearnTurnTag.whyUnit`) and its text is said
 *  by the mistake turn — one unit, two readers. */
export function turnDecisionWhy(i: {
  decision: boolean; focusOwnsMove: boolean; fenBefore: string; playedSan: string;
  before: { topLines?: ReadonlyArray<{ evaluation: number; mate?: number | null; moves: readonly string[] }> } | null;
  /** REQUIRED: the student's contested bar (`learnContestedBar`). */
  bar: ContestedBar;
  /** REQUIRED (null = unknown): their last move, the one that made the board. */
  prior: PriorMove;
}): WhyResult | null {
  if (!i.decision || i.focusOwnsMove || !i.before) return null;
  return decisionWhy({ fenBefore: i.fenBefore, playedSan: i.playedSan, lines: (i.before.topLines ?? []).map((l) => ({ evaluation: l.evaluation, mate: l.mate ?? null, moves: l.moves })), bar: i.bar, prior: i.prior });
}

export function learnMistakeTurns(i: {
  pending: PendingTheirMistake | null;
  /** The pending lesson belongs to the board the student just moved from. */
  pendingOnBoard: boolean;
  yours: Omit<LearnMistakeInput, 'seat' | 'studentReplySan' | 'holdOf' | 'memory' | 'seatLed' | 'habitNeed' | 'bar'>;
  /** REQUIRED: the student's rating (the contested bar's base). */
  rating: number;
  fenAfterReply: string;
  student: 'w' | 'b';
  holdOf: (tag: string) => HoldRecord | undefined;
  memory: MistakeGameMemory | null;
  focusOwnsMove: boolean;
  /** REQUIRED — the student's habit standing, for the ladder's habit. */
  habitNeed: HabitNeed;
  /** REQUIRED — the turn's decision why unit, computed ONCE for the turn
   *  (`turnDecisionWhy`) and carried on the door's tag too, so the door holds
   *  its own why exactly when this unit was built. Null: not a decision. */
  decisionWhy: WhyResult | null;
}): { theirs: string | null; yours: string | null; ladder: MistakeLadder | null; decisionWhy: WhyResult | null; memory: MistakeGameMemory } {
  let mem = i.memory ?? NEW_GAME_MEMORY;
  let theirs: string | null = null;
  if (i.pending && i.pendingOnBoard) {
    const { fenAfter: theirBoard, ...pendIn } = i.pending;
    const t = learnMistakeTurn({ ...pendIn, seat: 'them', theirReplySan: null, studentReplySan: i.yours.playedSan, holdOf: i.holdOf, memory: mem, seatLed: false, habitNeed: i.habitNeed, bar: learnContestedBar(i.rating, i.holdOf) });
    mem = nextGameMemory(mem, t, theirBoard, i.student);
    theirs = t.text;
  }
  const y = learnMistakeTurn({ ...i.yours, seat: 'you', studentReplySan: null, holdOf: i.holdOf, memory: mem, seatLed: !!theirs, habitNeed: i.habitNeed, bar: learnContestedBar(i.rating, i.holdOf) });
  let next = nextGameMemory(mem, y, i.fenAfterReply, i.student);
  let yours = y.text;
  let dWhy: WhyResult | null = null;
  if (!yours && i.yours.costCp !== null && !isFault(i.yours.costCp)) {
    const good = learnGoodDecision({ fenBefore: i.yours.fenBefore, playedSan: i.yours.playedSan, before: i.yours.before, holdOf: i.holdOf, memory: mem, ply: i.yours.ply, priorMove: i.yours.priorMove, seatLed: !!theirs, focusOwnsMove: i.focusOwnsMove });
    // THE DECISION'S WHY (fix C): the process praise, then the why unit —
    // their move against the move a player at their rating would weigh.
    if (!i.focusOwnsMove) dWhy = i.decisionWhy;
    const parts = [good?.text ?? null, dWhy?.unit ? dWhy.text : null].filter((x): x is string => !!x);
    if (parts.length) yours = parts.join(' ');
    if (good) next = withStems(next, [good.stem]);
  }
  return { theirs, yours, ladder: y.ladder, decisionWhy: dWhy, memory: next };
}
