/**
 * engineConstants
 * ---------------
 * Shared numeric thresholds for Stockfish evaluation output. Keeping
 * them in one place prevents the drift the chess-correctness audit
 * flagged (two independent MATE_EVAL_THRESHOLD declarations + one
 * 30000 literal, all expected to agree).
 *
 * Stockfish's UCI `info score mate <n>` is normalised to a centipawn
 * eval of ±MATE_EVAL_VALUE in stockfishEngine.parseMessage. Consumers
 * detect mate with `|eval| >= MATE_EVAL_THRESHOLD` — the threshold is
 * deliberately lower than the emitted value so partial tactical
 * scores (e.g. 25000 from an unusual multipv normalisation) still
 * read as forced mate.
 */

/** Centipawn value used when encoding a mate score. Emitted by the
 *  stockfish worker message parser; consumers should NOT compare
 *  directly to this number. Use MATE_EVAL_THRESHOLD instead. */
export const MATE_EVAL_VALUE = 30000;

/** Centipawn threshold for detecting a mate-encoded eval. Any eval
 *  with `Math.abs(eval) >= MATE_EVAL_THRESHOLD` represents a forced
 *  mate in the line. */
export const MATE_EVAL_THRESHOLD = 20000;

/** The mate score for a UCI `score mate <n>`, from the same side as `n`:
 *  ±(MATE_EVAL_VALUE − |n|), so the DISTANCE rides inside the one number every
 *  annotation already stores (a shorter mate scores higher, as it should).
 *  `n = 0` (side to move is mated) keeps the bare sentinel. */
export function mateEvalFor(n: number): number {
  const sign = n > 0 ? 1 : -1;
  return sign * (MATE_EVAL_VALUE - Math.min(Math.abs(n), MATE_EVAL_VALUE - MATE_EVAL_THRESHOLD));
}

/** How many moves the forced mate in `evaluation` is, or null when the eval is
 *  not a mate or carries no distance (the bare sentinel — a stored eval from
 *  before the distance was encoded). */
export function mateDistanceOf(evaluation: number | null | undefined): number | null {
  if (!isMateEval(evaluation)) return null;
  const n = MATE_EVAL_VALUE - Math.abs(evaluation as number);
  return n > 0 ? n : null;
}

/** The longest mate a "you gave up the mate" verdict may stand on by itself.
 *  A search of any depth sees a mate this short, so a read after the move that
 *  shows none is the truth; a longer one can sit past the horizon of the read
 *  after the move (clean-pass review walk 2026-10-04, G1 37.h3: graded a
 *  BLUNDER for missing Qb4+'s mate in 11 — h3 mates in 14). A longer mate given
 *  up is graded like any other move, in expected points. */
export const SHORT_MATE_MOVES = 3;

/** A read at or above this, after a move that had a LONGER forced mate before
 *  it, cannot tell a mate kept past the read's horizon from one let go (37.h3:
 *  +7.46 read, mate in 14 on a deeper search). Such a move is not flagged — the
 *  board has not proven a slip. Below it, the drop itself is the proof. */
export const MATE_HORIZON_CP = 500;

/** True when an evaluation represents a forced mate rather than a
 *  centipawn score. Use everywhere mate-vs-eval branching matters. */
export function isMateEval(evaluation: number | null | undefined): boolean {
  if (evaluation === null || evaluation === undefined) return false;
  return Math.abs(evaluation) >= MATE_EVAL_THRESHOLD;
}

/** The signed mate (White's point of view, + = White mates) a stored eval
 *  carries, for rebuilding an engine line from it; null for a centipawn eval
 *  or a bare sentinel with no distance. Every line rebuilt from a stored
 *  number goes through this, so a mate is never read back as a plain score. */
export function storedMate(evaluation: number | null | undefined): number | null {
  if (!isMateEval(evaluation)) return null;
  const n = mateDistanceOf(evaluation);
  return n === null ? null : Math.sign(evaluation as number) * n;
}

/**
 * A WHITE-POV centipawn eval as SPOKEN text. A mate-encoded eval is never a
 * number — "-300.0" is `MATE_EVAL_VALUE / 100` read aloud, and a student heard
 * "the evaluation moved from -7.5 to -300.0" (WO-STANDARD-01 D-12, prod tape
 * 2026-09-22). The stored sentinel carries no depth, so the honest rendering
 * is "a forced mate for <side>"; a plain number renders in pawns, one decimal,
 * signed from White's side ("+1.2", "-0.4").
 */
export function describeEvalCp(evaluation: number): string {
  if (isMateEval(evaluation)) return `a forced mate for ${evaluation > 0 ? 'White' : 'Black'}`;
  const pawns = evaluation / 100;
  const fixed = pawns.toFixed(1);
  return fixed.startsWith('-') || fixed === '0.0' ? fixed : `+${fixed}`;
}

// ─── MOVE-QUALITY BANDS ──────────────────────────────────────────────────────
//
// 🔒 STOCKFISH MEASURES THE DIFFERENCE BETWEEN A MISTAKE AND AN INACCURACY
// (David 2026-08-10: "Use stockfish as the standard… I meant Stockfish to
// measure mistake vs inaccuracy"). Two rules follow, and they are separate:
//
//   1. The NUMBER is always Stockfish's own measured delta — the eval before the
//      move against the eval after, from the mover's perspective. Never inferred
//      from a label, never fabricated. `autoAnalyzeGame` used to reconstruct it
//      BACKWARDS from the classification ("blunder → call it 350, mistake → call
//      it 175"), feeding invented centipawns into the mistake puzzles and the
//      weakness spine — the label deciding the measurement it was supposed to
//      come from.
//   2. The BOUNDARIES live here, once. They were duplicated: the review graded
//      50 / 100 / 300 and `moveRating` graded 20 / 50 / 100 / 200 / 400. So one
//      Stockfish number produced two different words in the same session — a
//      150-centipawn move was a MISTAKE in the post-game review and an
//      INACCURACY from the coach's mouth; a 350 was a BLUNDER in one and a
//      MISTAKE in the other. David, on exactly this: "Chop down into one model
//      to maintain consistency plz."
//
// The review's set is the one kept: it is the Stockfish/chess.com convention and
// it is what the app's accuracy percentages and move labels have always shown to
// paying users. The coach was the newcomer, so the coach conforms.
//
// These are BANDS, not a threshold for SPEAKING. What is worth interrupting a
// student for is pedagogy, and it lives in the rating-adaptive gate
// (`slipWarrantsInterjection`) and `callInaccuracy`'s own floor — making a word
// mean one thing everywhere must not make the coach talk more.

/** At or above this, the move gave up enough to be called an inaccuracy. */
export const INACCURACY_CP = 50;
/** What an UNPRICED move is to the praise rule, decided by the surface
 *  (`WriterSettings.unpricedCredit`): on a graded game (Learn, Review, chat) a
 *  missing price is not proof the move was sound — 'refused'; a lesson's move
 *  is a taught book line — 'taught-line', credited when unpriced. */
export type UnpricedCredit = 'refused' | 'taught-line';

/** THE ONE PRAISE RULE (learn-mistakes-only bug 3): a line that credits a
 *  move — its trade, its recapture, its file, what it keeps — speaks only when
 *  the move's cost is under an inaccuracy. A priced move over it is never
 *  credited (four readers praised moves of 80–372 cp); an unpriced one only
 *  where the surface says its moves are a taught line (`unpriced`). */
export function creditableCost(costCp: number | null | undefined, unpriced: UnpricedCredit): boolean {
  if (typeof costCp === 'number') return costCp < INACCURACY_CP;
  return unpriced === 'taught-line';
}
/** At or above this, a mistake. */
export const MISTAKE_CP = 100;
/** At or above this, a blunder — unless the mover is still clearly winning. */
export const BLUNDER_CP = 300;

/** THE ONE DEPTH A COACH TURN IS READ AT — hint lane and grading lane alike.
 *
 * 🔒 TWO DEPTHS MEANT TWO BEST MOVES FOR ONE POSITION, AND THE COACH
 * CONTRADICTED ITSELF OUT LOUD (David's prod game, 2026-08-16). At
 * `6k1/1p4pp/p3p3/1q6/4P3/1P2QPPP/5R1K/3r4` the hint lane read depth 12 and
 * said "your strongest reply here is Kg2"; the capture lane read depth 14 and
 * logged the same position as `bestSan=Qc3`. He was told one move and then
 * marked wrong for not finding the other — and the second one is what reached
 * My Mistakes and the drill queue.
 *
 * There is no version of this where disagreeing is correct, so the depth is
 * not a per-lane choice any more. It is set at the GRADING depth, because the
 * read that judges the student must never be the shallower one; the hint,
 * which already lives behind a time budget, now shares it.
 *
 * The cache is keyed `(fen, depth)`, so agreeing also means the second lane
 * gets a hit instead of running a whole second search on the same board —
 * fewer engine seconds per turn, not more.
 */
export const COACH_TURN_DEPTH = 14;

/** The search time for the read of the board a Learn student moves FROM next
 *  (the coach's reply placed). Desktop reaches `COACH_TURN_DEPTH` well inside
 *  it; on the iPhone's asm engine the engine's own 2 s clock is the shorter, so
 *  the read ends on that clock — the deepest that engine reads at once, which
 *  then answers every later ask of the board (iOS engine reads, 2026-10-20). */
export const NEXT_BOARD_READ_MS = 2500;

// ── THE CHESS.COM BANDS, IN CHESS.COM'S OWN CURRENCY ────────────────────────
//
// 🔒 THE COUNTS DID NOT MATCH CHESS.COM BECAUSE THE TWO HALVES OF THE REVIEW
// SPOKE DIFFERENT LANGUAGES (David 2026-08-12: "I want the review to match
// chess.com's level so inaccuracies, mistakes, and blunders are listed the
// same, as well as the move percentage").
//
// The ACCURACY percentage already used the published model — win% via the
// lichess sigmoid, exponential decay, harmonic mean. But the move LABELS were
// raw centipawns (50/100/300), and chess.com does not grade in centipawns. It
// grades on EXPECTED POINTS LOST, which is the same quantity the accuracy
// figure is built from:
//
//     Best        0.00          Inaccuracy  0.05 – 0.10
//     Excellent   0.00 – 0.02   Mistake     0.10 – 0.20
//     Good        0.02 – 0.05   Blunder     0.20 – 1.00
//
// Expected points run 0–1 and win% runs 0–100, so the bands below are those
// numbers × 100. chess.com's own explanation of why this matters is exactly
// the bug we had: "the same centipawn loss can be a mistake in a tense
// position and barely an inaccuracy in a decided one."
//
// That is also why the old code needed a hand-rolled `STILL_WINNING_CP = 250`
// escape hatch — it was approximating, in the wrong currency, what win% does
// natively. Giving back 300cp at +9 barely moves the win probability; losing
// 100cp at 0.00 moves it a lot. Grade in win% and the patch is unnecessary.
//
// Source: https://support.chess.com/en/articles/8572705
/** Win-percentage points lost. At or above this, an inaccuracy. */
export const INACCURACY_WIN_PCT = 5;
/** At or above this, a mistake. */
export const MISTAKE_WIN_PCT = 10;
/** At or above this, a blunder. */
export const BLUNDER_WIN_PCT = 20;
/** Below this the move is "good"; above it and under inaccuracy, still good but
 *  no longer excellent. Kept so the bands stay a faithful copy of the table. */
export const EXCELLENT_WIN_PCT = 2;

/** The Elo the engine will ACTUALLY be limited to, clamped into the range
 *  Stockfish's `UCI_Elo` accepts.
 *
 *  Lives here, in the leaf, for two reasons. One owner, so the number in the
 *  audit line is the number in the engine — the old line printed the REQUESTED
 *  rating next to a search that had not been told any rating, and a label that
 *  reads as delivery is how a dead wire survives for weeks. And no coupling to
 *  `stockfishEngine`, which every coach test mocks: exporting it from there
 *  made the audit call `undefined()` under test, throwing the timed search into
 *  the recovery ladder. A logging helper must never be able to change which
 *  search runs.
 */
export const ENGINE_ELO_MIN = 1320;
const ENGINE_ELO_MAX = 3190;
export function limitStrengthElo(targetElo: number): number {
  return Math.max(ENGINE_ELO_MIN, Math.min(ENGINE_ELO_MAX, Math.round(targetElo)));
}

/** A cost in words coarse enough to survive the engine's depth (walk
 *  2026-09-30: "about 1.4 points" where a deeper read said 1.8). */
export function costWords(cp: number): string {
  const p = cp / 100;
  // Each bucket straddles the depth noise either side of its edge (walk
  // 2026-10-02: 0.2 said as "about half a pawn", 0.92 as "more than a pawn").
  // POINTS, NOT PAWNS (David 2026-10-13: "We don't use pawns, we use
  // points"). Material counts ("two pawns up") stay literal; a COST is points.
  if (p < 0.45) return 'a little';
  if (p < 0.75) return 'about half a point';
  if (p < 1.25) return 'about a point';
  if (p < 2) return 'more than a point';
  if (p < 3) return 'about two points';
  if (p < 5) return 'three or four points';
  return 'five points or more';
}

/** THE ONE GRADE-AND-COST TABLE (unity U2, 52-error walk: "an inaccuracy,
 *  costing about two pawns"; "cost you far more than a pawn" called
 *  "imprecise"). The grade is read off winning chance, the cost off pawns, and
 *  in a decided position they part ways. The WORD is the stored grade (one
 *  verdict per move); the pawn cost is spoken beside it only when it falls in
 *  that grade's own band, so the two can never contradict each other. */
export type SpokenGradeLabel = 'inaccuracy' | 'mistake' | 'blunder';
export const GRADE_WORD: Record<SpokenGradeLabel, string> = {
  inaccuracy: 'imprecise',
  mistake: 'a mistake',
  blunder: 'a blunder',
};
const GRADE_CEILING_CP: Record<SpokenGradeLabel, number> = {
  inaccuracy: MISTAKE_CP,
  mistake: BLUNDER_CP,
  blunder: Infinity,
};
/** Does a cost of `costCp` belong beside this grade? Below `INACCURACY_CP / 10`
 *  it rounds to nothing and contradicts any grade. */
export function costFitsGrade(label: SpokenGradeLabel, costCp: number | null | undefined): boolean {
  if (costCp == null || !Number.isFinite(costCp) || costCp < 5) return false;
  return costCp <= GRADE_CEILING_CP[label];   // a pawn is where an inaccuracy ends — "about a pawn" fits it
}

/** Did the mover have a forced mate (white-POV engine evals, mate sentinels)
 *  BEFORE the move and no longer have one AFTER it? The one read every batch
 *  surface uses to say "the better move mated" (clean-pass walk 2026-10-04). */
export function moverGaveUpMate(
  preEval: number | null | undefined, postEval: number | null | undefined, moverColor: 'white' | 'black',
): boolean {
  if (preEval == null || !isMateEval(preEval)) return false;
  const sign = moverColor === 'white' ? 1 : -1;
  if (preEval * sign <= 0) return false;
  return !(postEval != null && isMateEval(postEval) && postEval * sign > 0);
}

/** The shallowest search an engine LINE may come from before a narration rests
 *  a claim on it (what a line wins, where a plan leads, the blow it delivers):
 *  deeper than the review's quick sweep (`BATCH_SHALLOW_DEPTH` = 12). The deep
 *  dive aims at 16 and, time-budgeted on a phone, may stop short of it — any
 *  re-search past the sweep counts. */
export const TRUSTED_LINE_DEPTH = 13;

/** 🔒 THE ONE REVIEW DEPTH (2026-10-13). A review reads every position to this
 *  depth before it grades a move (`startReviewReads`), a stored grade is trusted
 *  only at this depth (`VERDICT_TRUST_DEPTH`), and a game graded at it opens
 *  whole. One number, so the three can never drift apart. */
export const REVIEW_READ_DEPTH = 16;

/** 🔒 A READ ALREADY TAKEN IS REUSED (David 2026-11-24 plan, built 2026-12-06:
 *  "If a user goes to review a learn game it should review instantly because
 *  we cache the game"). Learn reads every position it judges at the coach-turn
 *  depth, and the engine files each such read in the position cache; a review
 *  takes any stored read at least this deep instead of reading the position
 *  again (on an iPhone a depth-16 read is ~17 s a position). Positions with no
 *  such read are still read at `REVIEW_READ_DEPTH`, and a flagged move is
 *  still deepened. The grade is the depth the student was graded at live —
 *  one verdict per move. */
export const REVIEW_REUSE_DEPTH = COACH_TURN_DEPTH;

/** 🔒 A COST REASON'S DEEP READ (WO-DECIDER-02, David 2026-10-28: "Stockfish
 *  12 runs on the phone, does that look 12 moves deep? Does looking that deep
 *  benefit us?"). Every move that cost a pawn or more gets one more search of
 *  each of its boards, deeper than the review's own: on 337 of his costly
 *  moves a reason was found for 73% at depth 16 and 80% at depth 22, and 13%
 *  of the moves depth 14 called costly were not at depth 22. Asked at this
 *  depth on the pooled engines' clock, so a phone stops where its time runs
 *  out and says how deep it got. */
export const COST_REASON_DEPTH = 20;

/** A position is DECIDED past this many centipawns either way — the eval
 *  fallback when no win/draw/loss read exists. The one number for "the game is
 *  decided" (`isContested`) and "their reply still wins" (`replyKeptWin`). */
export const DECIDED_EVAL_CP = 600;

/** A position is DECIDED when the practical result is lopsided — a swing inside
 *  a decided game is not important (kills the "+8→+5" false positive). WDL is
 *  the honest read; the eval magnitude is the fallback when WDL is absent.
 *  THE ONE CONTESTED READ: the importance computer and the why unit both ask it. */
const DECIDED_WDL = 900;      // per-mille win or loss
export function isContested(
  evalCpWhitePov: number | null,
  wdl: readonly [number, number, number] | null,
): boolean {
  if (wdl) return wdl[0] < DECIDED_WDL && wdl[2] < DECIDED_WDL;
  if (evalCpWhitePov != null) return Math.abs(evalCpWhitePov) < DECIDED_EVAL_CP;
  return true; // unknown → treat as contested; never silence on missing data
}

/** THE one strength floor. The same number the live estimate clamps at, so
 *  an opponent's target can never sit below a rating the estimator can
 *  express. Lives here, the leaf both read, so the estimator and the
 *  opponent's door never import each other. */
export const STRENGTH_FLOOR = 400;
