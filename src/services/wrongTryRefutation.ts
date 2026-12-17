import { Chess } from 'chess.js';
import { stockfishEngine } from './stockfishEngine';
import { refuteWrongTry } from './puzzleTeaching';
import type { StockfishAnalysis, WalkableLine } from '../types';
import { pvSans } from './moveInsight';
import { lineProof, lineProofFromUci, walkableLine, type Proof } from './proof';
import { unmarked } from '../utils/sanMark';

/** The engine seam, so tests can hand in canned reads. */
export interface RefutationEngine {
  analyzePosition(fen: string, depth: number): Promise<StockfishAnalysis>;
}

type WrongTryRead =
  /** The try loses something concrete: "Qe3? Then Bxg5, winning your pawn on g5." */
  | { kind: 'refuted'; text: string; replySan: string; replyFrom: string; replyTo: string; line?: WalkableLine;
      /** The try and the engine's answer, as the one Proof shape every coach
       *  surface carries (one-coach P3) — what a record keeps. */
      proof: Proof }
  /** The try is still good, just not the puzzle's line — said honestly. */
  | { kind: 'also-good'; text: string }
  /** A game review's question: the try keeps the position as well as the
   *  best move did (`holdsAtCp`) — it answers the question too. */
  | { kind: 'holds'; text: string };

const DEPTH = 12;
/** A review try this close to the best move (cp, the mover's side) holds. */
export const TRY_HOLDS_CP = 100;
/** A review try that loses less than this, with nothing concrete against it,
 *  is playable — never "the chance is gone" (a puzzle's word). */
export const TRY_SMALL_LOSS_CP = 200;
/** A try that keeps the mover this far ahead is "still good", not wrong. */
const STILL_WINNING_CP = 250;

/**
 * WHAT A WRONG TRY RUNS INTO — Learn's weighing ("you'd love Nd4 — but exd4
 * and it falls apart") brought to the puzzle board (hand walk 2026-10-01: a
 * wrong move was answered with a hint toward the answer and never with why
 * the move tried fails).
 *
 * The engine picks the opponent's best reply to the try; `replyPunishment` says
 * what that reply does, board-checked (mate, fork, material won, pin). Null
 * when the refutation is quiet or positional — the caller keeps its hint, and
 * nothing vague is said (empty > generic).
 *
 * Honesty first: a puzzle accepts one line, but a try can be winning too. When
 * it keeps the mover clearly ahead it is NOT called a mistake.
 */
export async function readWrongTry(
  fen: string,
  trySan: string,
  engine: RefutationEngine = stockfishEngine,
  /** A review's question (not a puzzle): the best move's eval, the mover's
   *  side. A try within `TRY_HOLDS_CP` of it holds — it is not refuted (David
   *  2026-12-05, a review stop at move 2 refuted a3 for "letting them develop"). */
  holdsAtCp: number | null = null,
): Promise<WrongTryRead | null> {
  let afterTry: string;
  let moverSign: 1 | -1;
  try {
    const c = new Chess(fen);
    moverSign = c.turn() === 'w' ? 1 : -1;
    if (!c.move(trySan)) return null;
    if (c.isCheckmate()) return { kind: 'also-good', text: `${unmarked(trySan)} is mate too — find the line this puzzle is built on.` };
    afterTry = c.fen();
  } catch {
    return null;
  }

  let read: StockfishAnalysis;
  try {
    read = await engine.analyzePosition(afterTry, DEPTH);
  } catch {
    return null;
  }
  const moverEval = read.evaluation * moverSign; // after the try, mover POV
  if (holdsAtCp !== null && moverEval >= holdsAtCp - TRY_HOLDS_CP) {
    return { kind: 'holds', text: `${trySan} works too — it keeps the position as well as the best move does.` };
  }
  if (moverEval >= STILL_WINNING_CP) {
    return { kind: 'also-good', text: `${trySan} still keeps you on top, but there's a stronger move here.` };
  }

  const reply = uciToSan(afterTry, read.bestMove);
  if (!reply) return null;
  // The try and the engine's answer to it, walkable on the board.
  const replyLine = pvSans(afterTry, read.topLines?.[0]?.moves ?? [read.bestMove], 4);
  const line = walkableLine(fen, [trySan, ...replyLine], trySan) ?? undefined;
  const proof = lineProof({ fen, sans: line ? line.plies.map((x) => x.san) : [trySan, reply.san] }, 'you') ?? { kind: 'line' as const, exact: false, short: `${trySan}, ${reply.san}`, full: `${trySan}, then ${reply.san}` };
  // WHY THE TRY FAILS — the ONE puzzle teacher every Tactics board speaks
  // (`refuteWrongTry`, merged 2026-10-11: this shell and that one worded the
  // same miss two ways on two boards). It reads the one error computer and
  // never names the answer — finding it is the puzzle.
  const taught = await refuteWrongTry({
    fenBefore: fen, wrongSan: trySan,
    analyse: () => Promise.resolve({ moves: read.topLines?.[0]?.moves ?? [read.bestMove], cpWhite: read.evaluation, earlier: read.topLines?.[0]?.earlier?.moves ?? null }),
  });
  // A forced mate the engine reports outranks a line too short to show it.
  if (read.isMate && moverEval < 0 && taught?.kind !== 'mate') {
    return { kind: 'refuted', text: `${trySan}? Then ${reply.san}, and they have a forced mate.`, replySan: reply.san, replyFrom: reply.from, replyTo: reply.to, line, proof };
  }
  if (!taught) return null;
  if (taught.kind === 'not-best') return { kind: 'also-good', text: taught.text };
  // A REVIEW TRY THAT ONLY GIVES UP A LITTLE is playable: the puzzle's "the
  // chance is gone" reads a level position as a lost win (2026-12-05: a3 at
  // move 2 was "refuted" for letting them develop).
  if (holdsAtCp !== null && taught.kind === 'chance-gone' && holdsAtCp - moverEval < TRY_SMALL_LOSS_CP) {
    return { kind: 'also-good', text: `${trySan} is playable, but it gives up some of your edge. There is a stronger move here.` };
  }
  const shown = taught.uci.length ? lineProofFromUci(taught.fenAfter, taught.uci, 'they') : null;
  return { kind: 'refuted', text: taught.text, replySan: reply.san, replyFrom: reply.from, replyTo: reply.to, line, proof: shown ?? proof };
  return null;
}

function uciToSan(fen: string, uci: string): { san: string; from: string; to: string } | null {
  try {
    const m = new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return m ? { san: m.san, from: m.from, to: m.to } : null;
  } catch {
    return null;
  }
}

/**
 * ONE spoken line per wrong try (PostHog, David's phone, 2026-10-02): the
 * refutation, the method the miss earned, and the next hint rung used to go
 * out as separate `speak` calls a few ms apart, so each cut off the one before
 * it. Order is pedagogical — why the try fails, how to think about it, where
 * to look next. Empty parts drop; a part that repeats an earlier one is said
 * once.
 */
export function composeWrongTryLine(
  ...pieces: Array<string | null | undefined>
): string {
  const parts: string[] = [];
  for (const raw of pieces) {
    const p = raw?.trim();
    if (!p || parts.some((q) => q === p || q.includes(p))) continue;
    parts.push(/[.!?…]$/.test(p) ? p : `${p}.`);
  }
  return parts.join(' ');
}
