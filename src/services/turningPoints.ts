// turningPoints — WHERE a game review stops to ask, and what it says after
// (David 2026-10-06: "in review only, at that moment a question posed to the
// user. And for them to have a chance to find the move on their own. One shot
// only, if still wrong then name right move with the why" … "the cause should
// be stated again. But in human language: 'Again you missed a knight fork,
// that's two this game. I suggest drilling this in tactics.'").
//
// The method is the one strong coaches use on a student's game (Yusupov's
// "find the turning points — where the assessment of the position changed"):
//   1. TURNING POINTS, not every slip — the student's moves ranked by how much
//      WINNING CHANCE they cost (a win-% drop, so a swing inside a game that
//      was already decided does not count), the biggest few asked;
//   2. the student looks FIRST (one try on the board);
//   3. then the move, WHY it works, and the CAUSE in plain words — counted
//      across every slip of the game, so "that's two this game" is true even
//      when only the biggest moments are asked.
//
// PURE (G0): moves, evals and tactics are computed (the segment's engine
// eval, `landedTacticFor`, SEE, `moveWhy`); nothing is phrased by a model.

import { Chess, type PieceSymbol } from 'chess.js';
import { landedTacticFor, tacticWord } from './pvPlayback';
import { findHangingBySee } from './positionReadingService';
import { moveWhy } from './deliberation';
import { betterMoveReason, errorWhy, type SecondReads } from './inaccuracyCall';
// The second reads a turning segment carries, through the door the review
// page already reads.
export { recordSecondReads, NO_SECOND_READ } from './inaccuracyCall';
import { isMateEval, storedMate } from './engineConstants';
import { combinationReadOn } from './deepCombination';
import { winChancePercent } from './winChance';
import { positionOf } from '../utils/samePosition';
import { withArticle } from '../utils/andList';
import { captureRunAfterMove } from './captureRun';

/** How many turning points a review asks about (David: "the biggest few"). */
const TURNING_POINTS_ASKED = 3;
/** A move must cost at least this many points of winning chance to count. */
const TURNING_MIN_SWING = 10;
/** Still clearly won (or lost) after the move: a swing inside a decided game is
 *  not a turning point (+7 to +4 is still winning). */
const DECIDED_CHANCE = 75;

/** The segment fields this computer reads (a subset of the review's segment). */
export interface TurningSegmentLike {
  ply: number;
  san: string;
  fenBefore: string;
  classification: string | null;
  evalBefore: number | null;
  evalAfter: number | null;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  isCoachMove?: boolean;
  playerColor: 'white' | 'black';
  /** The engine's line FROM the best move (UCI, the best move first), when
   *  searched deep enough. */
  bestLineUci?: readonly string[];
  /** Their best line after the PLAYED move (UCI) — what the move allowed. */
  replyLineUci?: readonly string[];
  /** REQUIRED — the record's own second reads of those lines
   *  (`recordSecondReads`), so a far line is named on the one rule. */
  secondReads: SecondReads;
  /** The reason the ply's own verdict gives for the better move, as spoken.
   *  ONE REASON PER MOVE (unity U3): the reveal says this one when it exists. */
  verdictReason?: string;
}

type TurningCauseKind = 'missed-free' | 'missed' | 'walked-into' | 'hung';

/** Why the move went wrong, in a form that can be COUNTED (same id = same cause). */
export interface TurningCause {
  id: string;
  kind: TurningCauseKind;
  /** The tactic (fork/pin/…) for missed / walked-into. */
  tactic: string | null;
  /** The piece that does it: the student's for missed, theirs for walked-into,
   *  the student's hung piece for hung. */
  piece: PieceSymbol | null;
  /** hung only: the piece WAS guarded and loses the exchange — never said to
   *  be "left hanging" or told to "check it is still defended". */
  guarded?: boolean;
}

/** Why each flagged student ply was or was not asked — the audit row's body. */
export interface TurningTrace {
  ply: number;
  /** Winning chance (0–100) before and after the move, the student's side. */
  before?: number;
  after?: number;
  skip: 'no-eval-or-best' | 'small-swing' | 'decided' | null;
}

export interface TurningPoint {
  ply: number;
  fenBefore: string;
  playedSan: string;
  bestSan: string;
  bestUci: string;
  /** Points of winning chance the played move cost. */
  swing: number;
  /** The question, square-free — names the piece and the goal, never the answer. */
  question: string;
  /** Why the best move works, as a clause starting "it …" (computed), or null. */
  why: string | null;
  /** What the played move let them do ("win a piece for a pawn"), or null. */
  allowed: string | null;
  cause: TurningCause | null;
  /** How many slips of this game share the cause, up to and including this one. */
  causeCount: number;
  /** The best move gives material up: what the engine's line gets for it, a
   *  whole sentence said after the move (`combinationReadOn`). */
  combo?: string;
  /** A moment that brings its own words (a critical moment's reveal, which
   *  names the other tries and why they fail): said in place of the computed
   *  reveal, found or not. */
  reveal?: { found: string; shown: string };
}

const PIECE_NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

function moverPiece(fen: string, san: string): { piece: PieceSymbol; fenAfter: string } | null {
  try {
    const c = new Chess(fen);
    const m = c.move(san);
    return m ? { piece: m.piece, fenAfter: c.fen() } : null;
  } catch { return null; }
}

/** The cause of one slip — what the student missed, walked into, or left hanging. */
export function turningCause(seg: TurningSegmentLike, next: TurningSegmentLike | null): TurningCause | null {
  // MISSED A FREE PIECE: the move that was there takes a piece of theirs that
  // was simply loose (SEE says it is won) — the plainest miss there is.
  if (seg.bestMoveSan && seg.bestMoveSan !== seg.san) {
    try {
      const c = new Chess(seg.fenBefore);
      const m = c.move(seg.bestMoveSan);
      const them = seg.fenBefore.split(' ')[1] === 'b' ? 'w' : 'b';
      if (m?.captured && m.captured !== 'p' && findHangingBySee(seg.fenBefore).some((h) => h.square === m.to && h.color === them)) {
        return { id: 'missed-free', kind: 'missed-free', tactic: null, piece: m.captured };
      }
    } catch { /* fall through to the other causes */ }
  }
  // MISSED: the move that was there lands a tactic the played move did not.
  if (seg.bestMoveSan && seg.bestMoveSan !== seg.san) {
    const tactic = landedTacticFor(seg.fenBefore, seg.bestMoveSan);
    const best = moverPiece(seg.fenBefore, seg.bestMoveSan);
    if (tactic && best && landedTacticFor(seg.fenBefore, seg.san) !== tactic) {
      return { id: `missed:${tactic}:${best.piece}`, kind: 'missed', tactic, piece: best.piece };
    }
  }
  const played = moverPiece(seg.fenBefore, seg.san);
  if (!played) return null;
  // WALKED INTO: on the board the played move left, their best reply lands a tactic.
  if (next && positionOf(next.fenBefore) === positionOf(played.fenAfter) && next.bestMoveSan) {
    const tactic = landedTacticFor(next.fenBefore, next.bestMoveSan);
    const theirs = moverPiece(next.fenBefore, next.bestMoveSan);
    if (tactic && theirs) return { id: `into:${tactic}:${theirs.piece}`, kind: 'walked-into', tactic, piece: theirs.piece };
  }
  // HUNG: the played move left one of the student's pieces (knight or more) en prise.
  const mover = seg.fenBefore.split(' ')[1] === 'b' ? 'b' : 'w';
  // A piece is HUNG only when their best reply on that board takes it: SEE can
  // call a piece en prise that the engine's line never touches (Nd6, which
  // "still keeps you on top", was said to be left hanging — 2026-12-05).
  let replyTo: string | null = null;
  if (next && positionOf(next.fenBefore) === positionOf(played.fenAfter) && next.bestMoveSan) {
    try { replyTo = new Chess(next.fenBefore).move(next.bestMoveSan)?.to ?? null; } catch { replyTo = null; }
    if (!replyTo) return null;
  } else if (seg.replyLineUci && seg.replyLineUci[0]) {
    replyTo = seg.replyLineUci[0].slice(2, 4);
  }
  const hung = findHangingBySee(played.fenAfter)
    .filter((h) => h.color === mover && h.piece !== 'p' && h.piece !== 'k')
    .filter((h) => replyTo === null || h.square === replyTo)
    .sort((a, b) => b.gain - a.gain)[0];
  if (hung) return { id: `hung:${hung.piece}`, kind: 'hung', tactic: null, piece: hung.piece, ...(hung.defended ? { guarded: true } : {}) };
  return null;
}

const COUNT_WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];
const countWord = (n: number): string => COUNT_WORD[n] ?? String(n);

/**
 * The cause said again, in plain words, counted across the game — the line
 * that closes a turning point. A missed tactic points at the Tactics drill that
 * trains it (only where one exists).
 */
export function causeLine(cause: TurningCause, count: number, punishmentSaid = false): string {
  const piece = cause.piece ? PIECE_NAME[cause.piece] : 'piece';
  if (cause.kind === 'missed-free') {
    if (count <= 1) return `You missed a free ${piece}.`;
    return `Again you missed free material — that's ${countWord(count)} this game. Drill hanging pieces in Tactics.`;
  }
  if (cause.kind === 'missed') {
    const what = `${piece} ${tacticWord(cause.tactic ?? '')}`;
    if (count <= 1) return `You missed ${withArticle(what)}.`;
    return `Again you missed ${withArticle(what)} — that's ${countWord(count)} this game. Drill ${tacticWord(cause.tactic ?? '')}s in Tactics.`;
  }
  if (cause.kind === 'walked-into') {
    const what = `${piece} ${tacticWord(cause.tactic ?? '')}`;
    const habit = `Before every move, check what their ${piece} can reach.`;
    if (count <= 1) return punishmentSaid ? habit : `You walked into ${withArticle(what)}. ${habit}`;
    return `Again you walked into ${withArticle(what)} — that's ${countWord(count)} this game. ${habit}`;
  }
  // A GUARDED piece that loses the exchange is not "hanging", and "check it is
  // still defended" is the wrong habit for it — it was. Count instead.
  const habit = cause.guarded
    ? 'Before you let go of a piece, count what attacks it against what guards it — a cheaper attacker wins it even when it is guarded.'
    : 'Before you let go of a piece, check it is still defended.';
  const left = cause.guarded ? `That left your ${piece} where it loses material in the exchange.` : `That left your ${piece} hanging.`;
  if (count <= 1) return punishmentSaid ? habit : `${left} ${habit}`;
  return `Again a piece left where it can be won — that's ${countWord(count)} this game. ${habit}`;
}

/** The question for a turning point: what the position asks of the student,
 *  the piece and the goal — never the square or the move. Asked on the board
 *  BEFORE the game move, so it speaks of what is about to happen, not of what
 *  the game move did (David 2026-12-05: "a coach sitting next to you … asking
 *  questions along the way that help guide you to the right answer"). */
export function turningQuestion(cause: TurningCause | null): string {
  if (cause?.kind === 'missed-free') return 'Something of theirs is there for the taking. What do you play?';
  if (cause?.kind === 'missed') {
    const piece = cause.piece ? PIECE_NAME[cause.piece] : 'piece';
    return `Your ${piece} has ${withArticle(tacticWord(cause.tactic ?? ''))} here. Can you find it?`;
  }
  if (cause?.kind === 'walked-into') {
    const piece = cause.piece ? PIECE_NAME[cause.piece] : 'piece';
    return `Their ${piece} is ready to strike. What does it want, and what do you play?`;
  }
  // The piece is not hanging yet — the game move is what left it there — so
  // the question asks for the habit, not about a piece that looks safe.
  if (cause?.kind === 'hung') {
    return cause.guarded
      ? 'Before you move, count what attacks the square you go to against what guards it. What do you play?'
      : 'Before you move, check that the square you go to is safe. What do you play?';
  }
  return 'There is a better move here than the one you played. Find it.';
}

/** Spoken when the student finds it, or after the second miss. */
export function turningReveal(tp: TurningPoint, found: boolean): string {
  if (tp.reveal) return found ? tp.reveal.found : tp.reveal.shown;
  // Found, the counterfactual reads present: "it would take the rook" → "it takes the rook".
  const third = (v: string): string => (/(s|sh|ch|x|z)$/.test(v) ? `${v}es` : `${v}s`);
  // Every verb the "would" governs turns present: "it would head on to b6, and
  // trade it" → "it heads on to b6, and trades it" (2026-12-05 measure).
  const present = (w: string): string => (/^it would /.test(w)
    ? w.replace(/^it would (\w+)/, (_m, v: string) => `it ${third(v)}`)
      .replace(/, and ([a-z]+)(?= (it|the|your|their|a|an|on|to)\b)/g, (m, v: string) => (/s$/.test(v) ? m : `, and ${third(v)}`))
    : w);
  const head = found
    ? (tp.why ? `That's it: ${tp.bestSan} — ${present(tp.why)}.` : `That's it: ${tp.bestSan}.`)
    : (tp.why ? `The move was ${tp.bestSan} — ${tp.why}.` : `The move was ${tp.bestSan}.`);
  const withCombo = tp.combo ? `${head} ${tp.combo}` : head;
  if (found) return withCombo;
  const allowed = tp.allowed ? ` Your ${tp.playedSan} let them ${tp.allowed}.` : '';
  const cause = tp.cause ? ` ${causeLine(tp.cause, tp.causeCount, !!tp.allowed)}` : '';
  return `${withCombo}${allowed}${cause}`;
}

/** The segment fields the ONE turn ranking reads (both sides' moves). */
export interface RankableSegment {
  ply: number;
  san: string;
  playerColor: 'white' | 'black';
  evalBefore?: number | null;
  evalAfter?: number | null;
  classification?: string | null;
}

/** One move of either side, ranked by the winning chance it cost its mover. */
export interface RankedTurn {
  ply: number;
  san: string;
  playerColor: 'white' | 'black';
  /** Winning chance (0–100) before and after, the mover's side. */
  before: number;
  after: number;
  /** Points of winning chance the move cost its mover. */
  swing: number;
}

/** Why a move is not on the list, or null when it is. */
function turnSkip(seg: RankableSegment): { before?: number; after?: number; skip: TurningTrace['skip'] } {
  if (seg.evalBefore == null || seg.evalAfter == null) return { skip: 'no-eval-or-best' };
  const sign = seg.playerColor === 'white' ? 1 : -1;
  const before = winChancePercent(seg.evalBefore * sign);
  const after = winChancePercent(seg.evalAfter * sign);
  const swing = before - after;
  // The classifier's own word decides eligibility: a mistake or a blunder is a
  // moment worth asking about (KID audit 2026-10-06: Qh4 over Nxf1, a free
  // rook, moved the winning chance nine points, and a bare swing bar silenced
  // the one question the game was about). The swing RANKS; it gates only the
  // rest.
  const costly = seg.classification === 'mistake' || seg.classification === 'blunder';
  if (swing <= 0 || (!costly && swing < TURNING_MIN_SWING)) return { before, after, skip: 'small-swing' };
  // Decided either side of the move: still clearly winning, or lost before it.
  if (after >= DECIDED_CHANCE || before <= 100 - DECIDED_CHANCE) return { before, after, skip: 'decided' };
  return { before, after, skip: null };
}

/**
 * THE ONE TURN RANKING (OS-11 census 5, lead call 2026-10-20): every move of
 * BOTH sides, ranked by the winning chance it cost its mover. A swing inside a
 * decided game costs no winning chance, so no second "contested" gate is
 * needed. The game's thesis takes the top entry; the review's questions take
 * the student's entries from the same list — so the two can name different
 * moments only when the turn was the opponent's, and then the thesis says so.
 */
export function rankTurns(segments: ReadonlyArray<RankableSegment>): RankedTurn[] {
  const out: RankedTurn[] = [];
  for (const seg of segments) {
    const r = turnSkip(seg);
    if (r.skip || r.before === undefined || r.after === undefined) continue;
    out.push({ ply: seg.ply, san: seg.san, playerColor: seg.playerColor, before: r.before, after: r.after, swing: r.before - r.after });
  }
  return out.sort((a, b) => b.swing - a.swing || a.ply - b.ply);
}

/**
 * The turning points of one game, from the review's segments: the student's
 * flagged moves ranked by the winning chance they cost, the biggest
 * `TURNING_POINTS_ASKED` kept. Every flagged slip's cause is computed first,
 * so the count in the cause line covers the whole game.
 */
export function selectTurningPoints(
  segments: ReadonlyArray<TurningSegmentLike>,
  playerColor: 'white' | 'black',
  asked: number = TURNING_POINTS_ASKED,
  trace?: TurningTrace[],
): Map<number, TurningPoint> {
  const ordered = [...segments].sort((a, b) => a.ply - b.ply);
  const tally = new Map<string, number>();
  const all: TurningPoint[] = [];
  for (let i = 0; i < ordered.length; i++) {
    const seg = ordered[i];
    if (seg.isCoachMove || seg.playerColor !== playerColor) continue;
    if (seg.classification !== 'inaccuracy' && seg.classification !== 'mistake' && seg.classification !== 'blunder') continue;
    const next = ordered[i + 1] ?? null;
    const cause = turningCause(seg, next);
    const causeCount = cause ? (tally.get(cause.id) ?? 0) + 1 : 0;
    if (cause) tally.set(cause.id, causeCount);
    if (!seg.bestMoveSan || !seg.bestMoveUci || seg.bestMoveSan === seg.san) {
      trace?.push({ ply: seg.ply, skip: 'no-eval-or-best' });
      continue;
    }
    // The ONE ranking decides eligibility (`rankTurns`), never a copy of it.
    const r = turnSkip(seg);
    const at = { ply: seg.ply, ...(r.before !== undefined ? { before: Math.round(r.before) } : {}), ...(r.after !== undefined ? { after: Math.round(r.after) } : {}) };
    if (r.skip || r.before === undefined || r.after === undefined) { trace?.push({ ...at, skip: r.skip }); continue; }
    const swing = r.before - r.after;
    trace?.push({ ...at, skip: null });
    const mover: 'w' | 'b' = seg.fenBefore.split(' ')[1] === 'b' ? 'b' : 'w';
    const prev = ordered[i - 1];
    const moverColor: 'white' | 'black' = mover === 'w' ? 'white' : 'black';
    // THE WHY, from the computers every coach surface speaks: what the best
    // line wins (`betterMoveReason`, read off the line), else the move's own
    // job (`moveWhy`).
    // A MOVE THAT HUNG A PIECE: the better move is any safe one, so its why is
    // its own job ("it develops and hits the pawn on e5"), never a far plan
    // read off the engine's line ("head on to g5", 2026-12-05) — the move's
    // job is read FIRST, ahead of the verdict's line reason.
    let why: string | null = null;
    if (cause?.kind === 'hung') {
      try { const w = moveWhy(seg.fenBefore, seg.bestMoveSan, mover, prev && prev.ply === seg.ply - 1 ? captureRunAfterMove(null, prev.fenBefore, prev.san) : null); why = w ? `it ${w}` : null; } catch { why = null; }
    }
    if (!why) why = seg.verdictReason ?? null;
    if (!why) try {
      const prior = prev && prev.ply === seg.ply - 1 ? { fenBefore: prev.fenBefore, san: prev.san } : null;
      why = seg.bestLineUci && seg.bestLineUci.length > 0
        ? betterMoveReason(seg.fenBefore, seg.san, seg.bestMoveSan, seg.bestLineUci, moverColor, prior, false)
        : null;
    } catch { why = null; }
    if (!why) {
      try { const w = moveWhy(seg.fenBefore, seg.bestMoveSan, mover, prev && prev.ply === seg.ply - 1 ? captureRunAfterMove(null, prev.fenBefore, prev.san) : null); why = w ? `it ${w}` : null; } catch { why = null; }
    }
    // A SACRIFICE: the best move gives material up, so its why is what the
    // engine's line gets for it (`combinationReadOn`), said as its own
    // sentence — never the bare "it gives up the rook for the pawn", which
    // reads as the reason NOT to play it (d_24yObE8SLzY …Rxh2, 2026-12-05).
    let combo: string | null = null;
    try {
      const evalB = seg.evalBefore ?? null;
      const read = combinationReadOn(seg.fenBefore, moverColor === 'white' ? 'w' : 'b', seg.bestLineUci ?? null,
        evalB !== null && !isMateEval(evalB) ? evalB : null, storedMate(evalB));
      if (read) { combo = read.text; why = null; }
    } catch { combo = null; }
    if (!combo && why && /^(it )?(would )?gives? up\b/.test(why)) why = null;
    // WHAT THE PLAYED MOVE ALLOWED — their own best line after it.
    // From the ONE error computer (David 2026-10-10: "Unity!").
    let allowed: string | null = null;
    try {
      const prior = prev && prev.ply === seg.ply - 1 ? { fenBefore: prev.fenBefore, san: prev.san } : null;
      // What the move cost the mover, off the same two scores the swing reads.
      const costCp = seg.evalBefore !== null && seg.evalAfter !== null && !isMateEval(seg.evalBefore) && !isMateEval(seg.evalAfter)
        ? Math.max(0, (seg.evalBefore - seg.evalAfter) * (moverColor === 'white' ? 1 : -1)) : null;
      const ew = errorWhy({
        secondReads: seg.secondReads, costCp,
        fenBefore: seg.fenBefore, playedSan: seg.san, moverColor, bestSan: seg.bestMoveSan,
        bestLineUci: seg.bestLineUci ?? null, replyLineUci: seg.replyLineUci ?? [],
        missedMate: null, allowedMate: null, bestMate: null, quality: 'mistake', priorMove: prior,
        namesBetterMove: true,
      });
      allowed = ew.consequence ? ew.consequence.replace(/^it let them /, '') : null;
    } catch { allowed = null; }
    all.push({
      ply: seg.ply, fenBefore: seg.fenBefore, playedSan: seg.san,
      bestSan: seg.bestMoveSan, bestUci: seg.bestMoveUci,
      swing, question: turningQuestion(cause), why, allowed, cause, causeCount,
      ...(combo ? { combo } : {}),
    });
  }
  const chosen = all.sort((a, b) => b.swing - a.swing || a.ply - b.ply).slice(0, Math.max(0, asked));
  return new Map(chosen.map((t) => [t.ply, t]));
}

/** THE GAME'S TURN — the one answer to "where did the game turn?" (unity U1). */
interface GameTurn {
  ply: number;
  san: string;
  /** The move's cost to its mover, in pawns (null without evals). */
  swingPawns: number | null;
  /** Whose move it was — the review's questions are the student's, so a turn
   *  that was the opponent's is said as theirs. */
  mover: 'white' | 'black';
}

/**
 * THE ONE TURNING POINT OF A GAME: the top of the ONE ranking (`rankTurns`),
 * either side (OS-11 census 5). The review's questions are the student's
 * entries of the same list, so the closing line and the questions can name
 * different moves only when the game turned on the opponent's move.
 */
export function gameTurn(segments: ReadonlyArray<RankableSegment>): GameTurn | null {
  const top = rankTurns(segments)[0];
  if (!top) return null;
  const seg = segments.find((s) => s.ply === top.ply);
  const cost = seg && seg.evalBefore != null && seg.evalAfter != null
    ? ((seg.evalBefore - seg.evalAfter) * (seg.playerColor === 'white' ? 1 : -1)) / 100 : null;
  return { ply: top.ply, san: top.san, swingPawns: cost !== null && cost > 0 ? cost : null, mover: top.playerColor };
}
