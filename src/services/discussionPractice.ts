// Discussion Practice orchestration — the live faucet's loop, framework-
// agnostic so it's unit-testable and reusable across every play surface
// (OpeningPlayMode, Play-with-Coach, middlegame/endgame play). The React
// hook (useDiscussionPractice) is a thin shell over these functions.
//
// Loop: a move comes in -> detectSlip gates whether to engage -> if a
// slip, the coach asks "why did you play that?" -> the student answers
// (or skips) -> classifyMisconception maps it to a closed-set tag -> we
// log it to the shared bucket (gated by the learned/count-against rule).

import { habitNeedFrom } from './coachDecider';
import { weaknessSignalsNow } from './weaknessSignalLoader';
import { continueSentence } from '../utils/openSentence';
import { Chess, type Square } from 'chess.js';
import { detectSlip, slipSeverityLabel, type SlipInput, type SlipResult } from './slipDetector';
import { detectTactics } from './tacticsDetector';
import { buildReviewMoveTeaching } from './reviewMoveTeaching';
import { errorCallFor, NO_SECOND_READ } from './inaccuracyCall';
import { correctionWhy, reviewCorrectionText } from './whyUnit';
import { NO_BOARD_CONTEXT } from './whyCauses';
import { MISTAKE_KIND_LINE, correctionCauseFromBoard, mistakeKind } from './mistakeLadder';
import { correctionHabit } from './methodBeat';
import {
  classifyMisconception,
  type ClassifyMisconceptionInput,
  type MisconceptionClassification,
} from './misconceptionClassifier';
import { logMisconception, markSlipHinted, markSlipTakenBack } from './misconceptionService';
import { recordMoveQuestionAnswer } from './answerRecord';
import { addMistakePuzzleFromCapture, provenanceForGameId } from './mistakePuzzleService';
import { fileTakenBack } from './takenBackPuzzles';
import type { StudentSeat } from './recordSeat';
import { pvUciToSan } from './principleAttribution';
import type { MisconceptionSource, MisconceptionTagRecord } from '../types';
import { markEvidenceHinted, markEvidenceTakenBack, recordCapabilityEvidence, type CapabilityEvidenceRecord } from './capabilityEvidence';
import { positionPosed, planPosed } from './moveInsight';
import { withArticle } from '../utils/andList';
import { profileForWrite } from './recordProfile';

/** Decide whether a played move warrants the "why?" prompt. Thin
 *  re-export so callers import one module. */
export function evaluateMove(input: SlipInput): SlipResult {
  return detectSlip(input);
}

/** The spoken-safe question the coach asks. CLEAN + NEUTRAL by contract
 *  (CLAUDE.md §coach-voice, rule 1): IDENTICAL for good and bad moves, with
 *  ZERO board facts — no piece, no square, no tactic, and no "that steps away
 *  from the line" (which telegraphs it was worse). The student must not know
 *  whether they're praised or corrected, or the reasoning data is
 *  contaminated. The grounded truth lives in the REVEAL, after they answer. */
export function buildWhyPrompt(_slip?: SlipResult): string {
  return "Why'd you play that?";
}

/** The GROUNDED reveal — shown ONLY after the student commits a reason (or taps
 *  Hint). Danya-voiced, computed from the board (G0): names what the move DID.
 *  - slip → what it ALLOWED (a mover piece now hanging), else a neutral "gives
 *    ground" (the precise refutation is the classifier's coachNote on capture).
 *  - good → the tactic the move SET UP (a probe: "did you spot it?").
 *  Conservative — never claims a tactic that isn't on the board. */
export function buildGroundedReveal(args: {
  kind: 'slip' | 'good';
  fenAfter: string;
  moverColor: 'w' | 'b';
  bestSan?: string;
}): string {
  const det = detectTactics(args.fenAfter);
  if (args.kind === 'good') {
    // Only credit a tactic the MOVER owns — its source piece must be theirs.
    // detectTactics scans the whole board, so without this filter an OPPONENT
    // tactic (or one that predates the move) earns the student an atta-boy
    // (David 2026-07-11: "did you spot it?" fired on nearly every move of his
    // game — per-move praise noise that tunes out).
    const named = findMoverTactic(args.fenAfter, args.moverColor, det.tactics);
    if (named) {
      const tactic = named.type.replace(/_/g, ' ');
      // Rotate stems (narration voice rule 9) — deterministic off the board so
      // back-to-back recognitions don't parrot the same line.
      const variant = args.fenAfter.length % 3;
      const stems = [
        `That sets up ${withArticle(tactic)} — did you spot it?`,
        `There's ${withArticle(tactic)} in that move.`,
        `Quietly strong — it carries ${withArticle(tactic)}.`,
      ];
      return stems[variant];
    }
    return 'Solid — that keeps your position humming.';
  }
  // slip: name what the move left hanging (precise, side-aware), else neutral.
  const hang = det.hangingPieces.find((hp) => hp.color === args.moverColor);
  if (hang) {
    return `That leaves the ${PIECE_LABEL[hang.piece] ?? 'piece'} on ${hang.square} hanging.`;
  }
  return 'Not quite — that gives ground; there was better.';
}

const PIECE_LABEL: Record<string, string> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king',
};

/** The first detected tactic whose SOURCE piece belongs to `moverColor`, or
 *  null. The tactic's involvedSquares[0] is its acting piece (fork source,
 *  pinning piece, …) — checking its owner is what makes "you set up a fork"
 *  a claim about THE STUDENT'S move instead of anything on the board.
 *  Exported for the good-move gate in useDiscussionPractice. */
export function findMoverTactic(
  fenAfter: string,
  moverColor: 'w' | 'b',
  tactics?: ReturnType<typeof detectTactics>['tactics'],
): { type: string } | null {
  try {
    const list = tactics ?? detectTactics(fenAfter).tactics;
    const board = new Chess(fenAfter);
    return (
      list.find((t) => {
        if (t.type === 'none' || t.involvedSquares.length === 0) return false;
        const src = board.get(t.involvedSquares[0] as Square);
        return !!src && src.color === moverColor;
      }) ?? null
    );
  } catch {
    return null;
  }
}

/**
 * buildSlipReveal — the teach shown after the "why did you play that?" picker
 * (David 2026-07-10: "I want the best move to be told, along with the why
 * behind it" + "I need to know if it's a blunder or mistake").
 *
 * ONE COACH (David 2026-11-18: "Unify the other coach surfaces as well"): the
 * grade, what the move allowed with its line, why it failed and the better
 * move with what it does come from the ONE error computer every surface asks
 * (`errorCallFor` → `errorWhy`), and the correction closes on the ONE habit
 * (`correctionHabit`). This used to be its own copy — a hanging-piece read, an
 * engine walk reworded "The engine plays" → "The best move was", and no habit.
 * A cost under every grade still names the better move with its board job.
 */
export function buildSlipReveal(args: {
  cpLoss: number;
  fenBefore: string;
  fenAfter: string;
  playedSan: string;
  moverColor: 'w' | 'b';
  bestSan?: string;
  /** The engine's best line in SAN from `fenBefore` (index 0 = the best move). */
  bestPvSan?: string[];
  /** Their reply line after the played move (UCI), when the surface has it;
   *  otherwise the board's own answer is read. */
  replyPvUci?: readonly string[];
}): string {
  const moverFull: 'white' | 'black' = args.moverColor === 'w' ? 'white' : 'black';
  const bestLineUci: string[] = [];
  try {
    const c = new Chess(args.fenBefore);
    for (const san of args.bestPvSan ?? (args.bestSan ? [args.bestSan] : [])) {
      const m = c.move(san);
      if (!m) break;
      bestLineUci.push(`${m.from}${m.to}${m.promotion ?? ''}`);
    }
  } catch { /* the playable prefix */ }
  const quality = slipSeverityLabel(args.cpLoss);
  // THE WHY UNIT LEADS (one coach, PLAN-WHY-DECIDER fix P): the same unit
  // Learn and Review use — the move, what it allowed, the better move named
  // (the move is past), proved on the line — then the mistake kind and its
  // habit. The error computer below speaks when the board proves no unit.
  if (quality && args.bestSan) {
    // THE ONE CAUSE Learn and Review give this move (`correctionCauseFromBoard`).
    const computedCause = correctionCauseFromBoard({ priorMove: null, secondReads: NO_SECOND_READ, fenBefore: args.fenBefore, playedSan: args.playedSan, moverColor: moverFull, bestSan: args.bestSan, bestLineUci, replyLineUci: args.replyPvUci ?? [], costCp: args.cpLoss, quality, surface: 'chat' });
    const w = correctionWhy({ fenBefore: args.fenBefore, playedSan: args.playedSan, bestSan: args.bestSan, replyLineUci: args.replyPvUci ?? [], bestLineUci, namedSquares: [], costCp: args.cpLoss, standing: null, context: NO_BOARD_CONTEXT, computedCause });
    if (w.unit) {
      const kind = mistakeKind({ fenBefore: args.fenBefore, playedSan: args.playedSan, bestSan: args.bestSan, bestLineUci, replyLineUci: args.replyPvUci ?? [], candidateUci: [], costCp: args.cpLoss ?? null, causeKind: w.unit.cause.board ? 'positional' : w.unit.cause.direction === 'loss' ? (w.unit.cause.kind === 'mate' ? 'allowed-mate' : 'allowed-capture') : 'missed-win' });
      const habit = correctionHabit({ bestSan: args.bestSan, cpLossCp: args.cpLoss, ignoredThreat: false, slip: null, allowed: w.unit.cause.direction === 'loss', habitNeed: habitNeedFrom(weaknessSignalsNow() ?? []) });
      return `${reviewCorrectionText(w, quality)} ${MISTAKE_KIND_LINE[kind]} ${habit?.text ?? ''}`.trim();
    }
  }
  const call = quality ? errorCallFor({
    secondReads: NO_SECOND_READ,
    fenBefore: args.fenBefore, playedSan: args.playedSan, moverColor: moverFull,
    bestUci: bestLineUci[0] ?? null, bestLineUci,
    replyLineUci: args.replyPvUci ?? null,
    quality, missedMate: null, allowedMate: null, cpLoss: args.cpLoss,
    // The move is past: the better move is named with its job.
    namesBetterMove: true,
  }) : null;
  if (call) {
    const habit = correctionHabit({ bestSan: args.bestSan ?? null, cpLossCp: args.cpLoss, ignoredThreat: false, slip: null, allowed: call.allowed, habitNeed: habitNeedFrom(weaknessSignalsNow() ?? []) });
    return `That was ${call.sentence} ${habit?.text ?? ''}`.trim();
  }
  return args.bestSan ? answerShown(args.fenBefore, args.bestSan) : 'There was better.';
}

/**
 * THE ANSWER, SHOWN — the one sentence every surface says when the student has
 * run out of tries or the move is past and no grade fits: the better move in
 * SAN with its board job (`buildReviewMoveTeaching`). One wording, so no
 * surface keeps a private "The best move was …" (the Play-tab practice reveal
 * read out raw engine notation, "The best move was g1f3").
 */
export function answerShown(fenBefore: string, bestSan: string): string {
  const mech = buildReviewMoveTeaching(fenBefore, bestSan, true);
  return mech ? `The best move was ${bestSan}. ${mech}` : `The best move was ${bestSan}.`;
}

/**
 * A warm, reason-AWARE lead-in for the slip reveal (David's §4 "post-answer
 * grading — wrong answers get a reasoned burial"). It ACKNOWLEDGES the student's
 * stated intent, then the grounded reveal delivers the precise truth. Purely a
 * TONE that echoes the student's own category — it adds NO chess claim (the
 * reveal owns every board fact, G0). Deterministic off the reason string.
 */
export function gradeReasonLead(reason: string, mode: 'chip' | 'typed' | 'hint'): string {
  if (mode === 'hint') return "No worries — let's look at it together. ";
  const r = reason.toLowerCase();
  if (/win material|trade pieces/.test(r)) return 'Going for material — ';
  if (/attack the king/.test(r)) return 'Going for the king — ';
  if (/king safe|keep my king/.test(r)) return 'Playing it safe — ';
  if (/develop/.test(r)) return 'Natural development — ';
  if (/space|open a line/.test(r)) return 'Fair bid for space — ';
  if (/to safety|to defend/.test(r)) return 'Trying to shore it up — ';
  return 'Fair idea — ';
}

/** Prepend the reason-graded lead to a reveal, lower-casing the reveal's first
 *  word so "I see the grab — that was a blunder…" reads as one sentence. When
 *  the lead ends in sentence punctuation (the Hint case), the reveal keeps its
 *  capital. Empty reveal → just the lead. */
export function withReasonLead(reveal: string, reason: string, mode: 'chip' | 'typed' | 'hint'): string {
  const lead = gradeReasonLead(reason, mode);
  if (!reveal.trim()) return lead.trim();
  const endsSentence = /[.!?]\s*$/.test(lead);
  const body = endsSentence ? reveal : continueSentence(reveal);
  return `${lead}${body}`;
}

interface CaptureMisconceptionArgs {
  classifyInput: ClassifyMisconceptionInput;
  source: MisconceptionSource;
  /** The slip's learned/count-against gate. When false we still teach
   *  (return the coachNote) but do NOT log to the weakness bucket. */
  shouldCount: boolean;
  /** The caller had NO best move for this ply (a `%eval` import before its deep
   *  dive), so the tag is provisional and the sweep re-attributes it later —
   *  see `MisconceptionTagRecord.attributionPending` (C2). */
  attributionPending?: boolean;
  /** Position + move context to persist with the tag. */
  context: {
    fen: string;
    /** REQUIRED — the seat the student played. A slip by the other side is
     *  never filed, neither as a tag nor as a puzzle (`recordSeat`). */
    studentSeat: StudentSeat;
    playedSan?: string;
    bestSan?: string;
    cpLoss?: number;
    /** The move's grade (`MisconceptionTagRecord.grade`). */
    grade?: 'inaccuracy' | 'mistake' | 'blunder';
    gamePhase?: 'opening' | 'middlegame' | 'endgame';
    moveNumber?: number;
    openingId?: string;
    openingName?: string;
    sourceGameId?: string;
    /** When the move was played (the game's date + ply). */
    playedAt?: number;
    takenBack?: boolean;
    /** The coach told the student this moment first: filed, never counted. */
    prompted?: boolean;
  };
}

interface CaptureMisconceptionResult {
  classification: MisconceptionClassification | null;
  /** The one-line teach to speak/show (empty when classification failed). */
  coachNote: string;
  /** True when a tag was actually written to the bucket. */
  logged: boolean;
  record?: MisconceptionTagRecord;
}

/** Classify a slip and, when it's a real misconception on a line that
 *  should count, log it. Always returns the coachNote so the surface can
 *  teach even when nothing is logged (unlearned line, or the move turned
 *  out fine). The classifier's hallucination guard means an off-vocab
 *  tag is dropped silently. */
/** A filed cost is capped here: past ten pawns the move simply lost, and a
 *  mate score subtracted from an eval (5602, 5004 in David's game) is not a
 *  cost anyone can teach from. */
export const FILED_COST_CAP = 1000;
/** Below this the engine says the move was as good as the best one. */
const NOT_A_SLIP_CP = 30;
/** One side this far ahead (mover POV, centipawns) … */
const DECIDED_CP = 400;
/** … and still this far ahead after the move: the result did not change. */
const STILL_DECIDED_CP = 300;

/**
 * IS THIS A SLIP THE RECORD SHOULD KEEP (David's drops, 2026-10-19)? Half the
 * filed mistakes in his log came from games already decided, and a dozen cost
 * nothing at all — a weakness built from those is noise the coach then teaches
 * to. A slip is filed when it cost something AND it was played while the game
 * was still open, or it threw a decided game away. Null = file it; otherwise
 * the reason it stays off the record.
 */
export function slipNotFiled(x: { cpLoss?: number; evalBefore?: number; evalAfter?: number }): 'no-cost' | 'decided' | null {
  if (typeof x.cpLoss === 'number' && x.cpLoss < NOT_A_SLIP_CP) return 'no-cost';
  const before = x.evalBefore;
  if (typeof before !== 'number' || Math.abs(before) < DECIDED_CP) return null;
  const after = typeof x.evalAfter === 'number' ? x.evalAfter : typeof x.cpLoss === 'number' ? before - x.cpLoss : null;
  if (after === null) return null;
  return Math.sign(after) === Math.sign(before) && Math.abs(after) >= STILL_DECIDED_CP ? 'decided' : null;
}

export async function captureMisconception(
  args: CaptureMisconceptionArgs,
): Promise<CaptureMisconceptionResult> {
  const classification = await classifyMisconception(args.classifyInput);
  if (!classification) {
    return { classification: null, coachNote: '', logged: false };
  }

  const coachNote = classification.coachNote;

  // 'none' = the move was actually fine; teach nothing to log.
  if (classification.tag === 'none') {
    return { classification, coachNote, logged: false };
  }
  // AN INACCURACY NO SKILL NAMES IS NOT LOGGED (2026-10-18). With a best move
  // every slip is named (`slipCause`); `other` is left only when there was no
  // best move to compare, and a small leak with no named skill feeds no tile.
  if (classification.tag === 'other' && args.context.grade === 'inaccuracy') {
    return { classification, coachNote, logged: false };
  }
  if (slipNotFiled({ cpLoss: args.context.cpLoss, evalBefore: args.classifyInput.evalBefore, evalAfter: args.classifyInput.evalAfterPlayed })) {
    return { classification, coachNote, logged: false };
  }

  // Always LOG the slip so it shows in Thinking Errors. The `counted` flag
  // carries the learned/count-against gate: an un-learned line is display-only
  // and doesn't inflate the formal weakness profile. (The classifier already
  // ran above — the old early-return threw its result away on un-learned lines,
  // which is why Thinking Errors sat empty after bulk import. We're not removing
  // the LLM call; we're keeping the result we already paid for.)
  const slip = {
    profileId: profileForWrite(args.context.sourceGameId),
    tag: classification.tag,
    fundamentalId: classification.fundamentalId,
    customLabel: classification.customLabel,
    source: args.source,
    fen: args.context.fen,
    studentSeat: args.context.studentSeat,
    playedSan: args.context.playedSan,
    bestSan: args.context.bestSan,
    cpLoss: typeof args.context.cpLoss === 'number' ? Math.min(args.context.cpLoss, FILED_COST_CAP) : args.context.cpLoss,
    ...(args.context.grade ? { grade: args.context.grade } : {}),
    gamePhase: args.context.gamePhase,
    moveNumber: args.context.moveNumber,
    openingId: args.context.openingId,
    openingName: args.context.openingName,
    userReason: args.classifyInput.userReason,
    coachNote,
    sourceGameId: args.context.sourceGameId,
    ...(args.context.playedAt !== undefined ? { playedAt: args.context.playedAt } : {}),
    takenBack: args.context.takenBack || ownTakenBack(args.context.sourceGameId, args.context.fen, args.context.playedSan),
    ownTakeback: ownTakenBack(args.context.sourceGameId, args.context.fen, args.context.playedSan),
    prompted: args.context.prompted,
    counted: args.shouldCount,
    attributionPending: args.attributionPending,
  };
  const record = await logMisconception(slip);
  // COUNT BOTH (David 2026-10-22): a missed shot whose line opens with a set-up
  // is filed under the set-up too — its own row, the same move.
  if (record && classification.setupTag) await logMisconception({ ...slip, tag: classification.setupTag, fundamentalId: undefined, customLabel: undefined, setup: true });

  // Option B (David 2026-05-25): a logged tactical/concrete slip with a
  // known best move ALSO becomes a drillable mistakePuzzle, so coach-caught
  // mistakes surface in My Mistakes + Tactics, not just as a tally. Deduped
  // by position inside the helper; fire-and-forget so capture never blocks.
  // A move the student took back themselves is never a puzzle (David
  // 2026-10-23: "not all undo moves get puzzles"); a miss the coach stopped
  // and took back is filed by its own door (`takenBackPuzzles`).
  if (record && args.shouldCount && args.context.bestSan && !slip.takenBack) {
    // The puzzle carries the GAME's provenance (source / opponent / date),
    // read off its record by id (C9). A live coach game is saved at its end,
    // after every slip in it was captured, so its rows honestly say coach /
    // unknown opponent / unknown date rather than guess.
    const ctx = args.context;
    void provenanceForGameId(ctx.sourceGameId)
      .then((from) => (ownTakenBack(ctx.sourceGameId, ctx.fen, ctx.playedSan) ? null : addMistakePuzzleFromCapture({
        fen: ctx.fen,
        studentSeat: ctx.studentSeat,
        playedSan: ctx.playedSan ?? '',
        bestSan: ctx.bestSan ?? '',
        cpLoss: ctx.cpLoss,
        gamePhase: ctx.gamePhase,
        moveNumber: ctx.moveNumber,
        openingName: ctx.openingName,
        from,
      })))
      .catch(() => undefined);
  }

  return {
    classification,
    coachNote,
    logged: record !== null,
    record: record ?? undefined,
  };
}

/** Moves the student took back themselves this session: a grade still being
 *  filed when the takeback came reads this before each write, so it can never
 *  file a puzzle the withdraw already looked for. */
const OWN_TAKEN_BACK = new Set<string>();
const takenBackKey = (gameId: string, fen: string, playedSan: string): string => `${gameId}|${fen.split(' ').slice(0, 4).join(' ')}|${playedSan}`;
function ownTakenBack(gameId: string | undefined, fen: string | undefined, playedSan: string | undefined): boolean {
  return !!gameId && !!fen && !!playedSan && OWN_TAKEN_BACK.has(takenBackKey(gameId, fen, playedSan));
}

/** THE STUDENT TOOK A MOVE BACK THEMSELVES (the bar's Takeback, "take that
 *  back" in chat), before or after its live grade. The slip and the evidence
 *  stay on the record marked as their own takeback, which weighs the miss
 *  half in the hold rate until they press Hint at that board
 *  (`takebackHinted`); and a mistake or worse still goes to the puzzles,
 *  graded at the one price through the taken-back door (David 2026-11-07: "A
 *  move you took back yourself with the Takeback button — this one I think
 *  should" → "weighted 0.5 if back button is pressed and full weight if back
 *  and hint are pressed"). This game, this board, this move only. */
export async function takeBackOwnMove(args: { gameId: string; fen: string; playedSan: string; studentSeat: StudentSeat }): Promise<{ slips: number; evidence: number }> {
  OWN_TAKEN_BACK.add(takenBackKey(args.gameId, args.fen, args.playedSan));
  fileTakenBack(args.fen, args.playedSan, args.gameId, null, args.studentSeat);
  const [slips, evidence] = await Promise.all([
    markSlipTakenBack(args.gameId, args.fen, args.playedSan),
    markEvidenceTakenBack(args.gameId, args.fen, args.playedSan),
  ]);
  return { slips, evidence };
}

/** After their own takeback the student pressed Hint at that board: the miss
 *  weighs in full again. */
export async function takebackHinted(args: { gameId: string; fen: string; playedSan: string }): Promise<{ slips: number; evidence: number }> {
  const [slips, evidence] = await Promise.all([
    markSlipHinted(args.gameId, args.fen, args.playedSan),
    markEvidenceHinted(args.gameId, args.fen, args.playedSan),
  ]);
  return { slips, evidence };
}

/** Where a piece of capability evidence was gathered. Re-exported here so a
 *  SURFACE declares its origin without importing the student-model store
 *  directly — the composition rule `surfaceComposition.scan` enforces. */
export type CapabilityOrigin = CapabilityEvidenceRecord['origin'];

/**
 * THE ENGINE LINES A LIVE CAPTURE HANDS THE CLASSIFIER (C3, 2026-09-22), in
 * the attributor's contract: SAN, `pvAfterPlayed` replayed from the board
 * AFTER the move, `pvAfterBest` from the board after the BEST move — and only
 * when the pre-move line actually starts with that best move (a line that does
 * not is worse than none; the sweep guards the same way). Evals go through as
 * MOVER-POV centipawns and only when real (a mate sentinel is not a number to
 * subtract).
 *
 * Lives here, beside `captureMisconception`, so a HOOK converts nothing and
 * imports no fact-computer for it: the one UCI→SAN converter is
 * `pvUciToSan`, reached through the service the hook already calls.
 */
export function engineLinesForCapture(args: {
  fenBefore: string;
  fenAfter: string;
  /** Engine best move at `fenBefore`, UCI, when one was read. */
  bestUci?: string;
  /** The engine's line FROM `fenBefore` (starts with its best move), UCI. */
  bestPvUci: readonly string[];
  /** The opponent's line FROM `fenAfter`, UCI — the punishment. */
  replyPvUci: readonly string[];
  /** Mover-POV centipawns; omit (undefined) when the read was a mate. */
  evalBeforeMover?: number;
  evalAfterMover?: number;
}): Pick<ClassifyMisconceptionInput, 'pvAfterPlayed' | 'pvAfterBest' | 'evalBefore' | 'evalAfterPlayed'> {
  const out: Pick<ClassifyMisconceptionInput, 'pvAfterPlayed' | 'pvAfterBest' | 'evalBefore' | 'evalAfterPlayed'> = {};
  if (args.replyPvUci.length > 0) {
    const san = pvUciToSan(args.fenAfter, [...args.replyPvUci]);
    if (san.length > 0) out.pvAfterPlayed = san;
  }
  if (args.bestUci && args.bestPvUci[0] === args.bestUci && args.bestPvUci.length > 1) {
    try {
      const c = new Chess(args.fenBefore);
      const m = c.move({ from: args.bestUci.slice(0, 2), to: args.bestUci.slice(2, 4), promotion: args.bestUci.slice(4, 5) || undefined });
      if (m) {
        const san = pvUciToSan(c.fen(), args.bestPvUci.slice(1));
        if (san.length > 0) out.pvAfterBest = san;
      }
    } catch { /* an illegal best move (stale read) — no afterBest line */ }
  }
  if (args.evalBeforeMover !== undefined) out.evalBefore = Math.round(args.evalBeforeMover) || 0; // `|| 0` folds -0 (a POV flip of 0)
  if (args.evalAfterMover !== undefined) out.evalAfterPlayed = Math.round(args.evalAfterMover) || 0;
  return out;
}

/**
 * RECORD WHAT THE MOVE DEMONSTRATED — the positive half, from the live board.
 *
 * This lives beside `captureMisconception` on purpose: they are the two halves
 * of one act ("what just happened to this student"), and separating them is how
 * the app ended up with 19 modules recording a MISS and exactly ONE recording a
 * HOLD. A surface calls the capture service; only the capture service talks to
 * the student model.
 *
 * Unconditional by design — it must see the CLEAN moves too, or the model can
 * only ever degrade. `recordCapabilityEvidence` returns 0 rows when the board
 * posed no fundamental worth answering, so quiet moves record nothing.
 */
export async function recordMoveEvidence(args: {
  fenBefore: string;
  playedSan: string;
  moverColor: 'white' | 'black';
  /** REQUIRED — the seat the student played; a move by the other side records
   *  nothing (`recordSeat`). */
  studentSeat: StudentSeat;
  cpLoss: number | null;
  origin: CapabilityOrigin;
  prompted: boolean;
  sourceGameId?: string;
  takenBack?: boolean;
  /** The engine's best move here, when the surface has it — lets the insight
   *  computer say what the position POSED (escape square, Greek gift, double
   *  attack), so a live Learn/Play move records it both ways. */
  bestSan?: string;
  /** The engine's line from `fenBefore` (UCI, its best move first), when the
   *  surface read one — the shot and its set-up are named off it. */
  bestLine?: readonly string[];
  /** The engine's lines on `fenBefore` (MultiPV, White's seat), passed ONLY by
   *  a surface that reads every move — the plan is judged off them both ways
   *  (`planPosed`); an imported game's lines on its mistakes alone never are. */
  everyMoveLines?: ReadonlyArray<{ moves: readonly string[]; evaluation: number; mate: number | null }>;
}): Promise<number> {
  const { bestSan, bestLine, everyMoveLines, ...rest } = args;
  const line = bestLine && bestLine.length > 1 ? bestLine : undefined;
  let playedUci = '';
  try { const m = new Chess(args.fenBefore).move(args.playedSan); playedUci = `${m.from}${m.to}${m.promotion ?? ''}`; } catch { playedUci = ''; }
  const plan = everyMoveLines && playedUci ? planPosed(args.fenBefore, playedUci, args.cpLoss, everyMoveLines) : [];
  return recordCapabilityEvidence({
    ...rest,
    profileId: profileForWrite(rest.sourceGameId),
    takenBack: rest.takenBack || ownTakenBack(rest.sourceGameId, rest.fenBefore, rest.playedSan),
    ownTakeback: ownTakenBack(rest.sourceGameId, rest.fenBefore, rest.playedSan),
    ...(bestSan ? { bestSan } : {}),
    ...(line ? { shotLine: line } : {}),
    alsoPosed: [...positionPosed(args.fenBefore, { bestSan, ...(line ? { bestLine: line } : {}), played: { san: args.playedSan, cpLoss: args.cpLoss } }), ...plan],
  });
}

/** A "find the move" question the coach asked during a game (Play's quiz)
 *  was answered: filed through the one answer door (persistent memory,
 *  2026-10-19 — it used to end at an audit row). */
export function recordMoveQuizAnswer(args: Omit<Parameters<typeof recordMoveQuestionAnswer>[0], 'help'>): void {
  void recordMoveQuestionAnswer({ ...args, help: 'none' });
}
