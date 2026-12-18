import { SET_UP_POSED } from './setUpChance';
import { Chess } from 'chess.js';
// Import-time auto-analysis — the third faucet (David 2026-05-21: "tie
// game analysis in without needing a full review"). Given the blunders a
// game's Stockfish scan already found, classify each into a closed-set
// misconception and log it to the shared bucket — no interactive "why?"
// required (userReason is absent; the coach classifies from position +
// best move + eval alone). Game Review's interactive capture and this
// passive path write to the SAME bucket; this just front-runs it.

import { captureMisconception } from './discussionPractice';
import { newMisconceptionId } from './misconceptionService';
import { gameDateMs } from '../utils/gameDate';
import { plyOfFen } from '../utils/plyOfFen';
import { recordCapabilityEvidence, type CapabilityMoveArgs } from './capabilityEvidence';
import { isStudentsMove } from './recordSeat';
import { db } from '../db/schema';
import { reportTeachingEffects } from './teachingEffectService';
import { useAppStore } from '../stores/appStore';
import { logAppAudit } from './appAuditor';
import { classifyMisconception } from './misconceptionClassifier';
import { emitWeaknessModelChanged } from './weaknessModelEvents';
import {
  replayPgnToFens,
  determinePlayerColor,
  uciToSan,
  buildMistakePuzzleFromCapture,
  mistakeProvenanceFromGame,
  puzzlePositionKey,
  type MistakePuzzleProvenance,
  generateMistakePuzzlesFromGame,
} from './mistakePuzzleService';
import { classifyPhase } from './gamePhaseService';
import { BOOK_FROM_PLY, OPENING_PLIES, pvUciToSan } from './principleAttribution';
import { findContinuationsAtPly } from './openingDetectionService';
import { costWords, isMateEval, storedMate } from './engineConstants';
import { decisiveReason, reasonPosed } from './decisiveReason';
import { storedFanBefore } from './moveIntent';
import { capEval } from './accuracyService';
import { isFixtureGame } from './fixtureGames';
import { isMisconceptionTagId, MISCONCEPTION_RULES_REV, POSITIVE_HALF_REV, THREAT_HALF_REV, type MisconceptionTagId } from '../data/misconceptionTags';
import { THREAT_MOTIF_TAGS } from './learnRecordTerms';
import { threatAnswersForGame, type ThreatPly } from './threatAnswerEvidence';
import { positionPosed } from './moveInsight';
import { bestLineOf, gameLineFrom, GAME_LINE_PLIES } from './annotationLine';
import { lookupPositionEvals } from './positionEvalCache';
import type { GameRecord, MisconceptionTagRecord, MistakePuzzle, MoveAnnotation, UserProfile } from '../types';
import { oneAtATime, type KeyedQueue } from '../utils/oneAtATime';
import { NO_PREV_CAPTURE, afterCapture, type PrevCaptureContext } from './captureRun';
import { MAIN_PROFILE_ID } from './recordProfile';

export interface BlunderForAnalysis {
  /** Position BEFORE the move (FEN). */
  fen: string;
  /** The coach told the student this moment first (`GameRecord.promptedPlies`):
   *  the slip is filed, but the hold rate does not count it. */
  prompted?: boolean;
  playedSan: string;
  bestSan?: string;
  cpLoss?: number;
  /** The move's grade (`MisconceptionTagRecord.grade`). */
  grade?: 'inaccuracy' | 'mistake' | 'blunder';
  gamePhase?: 'opening' | 'middlegame' | 'endgame';
  moveNumber?: number;
  /** Every SAN up to and including the played move — lets the classifier run
   *  the fundamentals attributor (the same one the review speaks). */
  historySans?: string[];
  /** Persisted engine lines (SAN) + eval (mover POV, cp) — unlock the eval/PV-
   *  gated fundamentals on the recording path so they become drillable
   *  weaknesses (David 2026-09-06). */
  pvAfterPlayed?: string[];
  pvAfterPlayedEarlier?: string[];
  pvAfterBest?: string[];
  evalBefore?: number;
  evalAfterPlayed?: number;
}

/** One ply the student played that was NOT a mistake — the POSITIVE half of the
 *  same game. Passed in rather than re-derived so the caller walks the game
 *  ONCE and both halves come out of one pass. */
export interface CapabilityPly {
  fenBefore: string;
  playedSan: string;
  cpLoss: number | null;
  /** The coach announced the moment before this move (Learn's critical-moment
   *  statement), so a find here is not unaided evidence. Default false. */
  prompted?: boolean;
  /** The coach steered the game into this question (a Learn focus game,
   *  `GameRecord.steeredPlies`): a find here counts half. Stamped only when
   *  true, so an unsteered game's record is unchanged (`POSITIVE_HALF_REV`). */
  steered?: boolean;
  /** What the insight computer says this position posed (their threat, the
   *  escape square, a named pattern) — recorded both ways with the ply. */
  alsoPosed?: Array<{ tag: MisconceptionTagId; posedImportance: number }>;
  /** On a costly ply: the engine's move and the history, so the slip is read
   *  for the ONE skill it breaks (`recordCapabilityEvidence`). */
  bestSan?: string;
  historySans?: string[];
  /** The line the shot is named from (`CapabilityMoveArgs.shotLine`). */
  shotLine?: string[];
}

interface AutoAnalyzeOptions {
  openingId?: string;
  openingName?: string;
  sourceGameId?: string;
  /** Count-against gate: only learned lines / principles become
   *  weaknesses. Imported games of a repertoire the user claims to know
   *  count; first-exposure lines don't. */
  learned: boolean;
  /** The student's non-mistake plies. Omitted = the caller has no positive
   *  evidence to file (an imported game with no per-ply data, say) — an honest
   *  absence, never a reason to invent one. */
  capabilityPlies?: readonly CapabilityPly[];
  /** REQUIRED — which side the student played. Every slip and every ply is
   *  checked against it (`recordSeat`): the record holds the student's moves
   *  only, never the coach's. */
  playerColor: 'white' | 'black';
  /** When the game was PLAYED (ms). Evidence from a game is dated by the game,
   *  never by when it was re-read: a backfill over old games stamped them
   *  "now" and an old slip reset a current streak (David's record, 2026-10-19). */
  playedAt?: number;
  /** Awaited between two rows — a BACKGROUND pass hands the thread back and
   *  waits out a live Learn game here, so a game re-read stops within one row
   *  when the student starts playing (the Learn freeze, 2026-10-21). A
   *  foreground caller (Review, a finished game) passes nothing. */
  betweenRows?: () => Promise<void>;
}

/** The game's own date in ms, or undefined when it cannot be read. Imported
 *  PGN dates are "2025.03.04"; a live game's are ISO. */
export function gamePlayedAt(game: { date?: string | null }): number | undefined {
  return gameDateMs(game.date);
}

interface AutoAnalyzeResult {
  classified: number;
  logged: number;
  /** Capabilities RECORDED as held from the same game. Reported so a caller —
   *  or a gate — can prove the positive half fired rather than assume it. */
  capabilitiesHeld: number;
  /** Rows written without a best move that a later pass RE-ATTRIBUTED once
   *  the deep dive landed one (C2). 0 on a first pass. */
  reattributed: number;
  /** Batch-written (`counted: false`) rows this pass UPGRADED to counted
   *  because the student reviewed the game (C1). 0 outside review. */
  countedUpgraded: number;
}

const NO_RESULT: AutoAnalyzeResult = { classified: 0, logged: 0, capabilitiesHeld: 0, reattributed: 0, countedUpgraded: 0 };


/** Classify + log a game's blunders without user interaction. Returns
 *  how many were classifiable and how many were actually logged (the
 *  count-against gate + the classifier's 'none'/off-vocab guards mean
 *  classified >= logged). Runs sequentially to stay gentle on the LLM. */
export async function autoAnalyzeBlunders(
  blunders: BlunderForAnalysis[],
  opts: AutoAnalyzeOptions,
): Promise<AutoAnalyzeResult> {
  let classified = 0;
  let logged = 0;
  for (const [i, b] of blunders.entries()) {
    if (i > 0) await opts.betweenRows?.();
    const result = await captureMisconception({
      classifyInput: {
        fen: b.fen,
        playedSan: b.playedSan,
        bestSan: b.bestSan,
        evalSummary: b.cpLoss === undefined ? undefined : costWords(b.cpLoss),
        gamePhase: b.gamePhase,
        ...(b.historySans ? { historySans: b.historySans } : {}),
        ...(b.pvAfterPlayed ? { pvAfterPlayed: b.pvAfterPlayed } : {}),
        ...(b.pvAfterPlayedEarlier ? { pvAfterPlayedEarlier: b.pvAfterPlayedEarlier } : {}),
        ...(b.pvAfterBest ? { pvAfterBest: b.pvAfterBest } : {}),
        ...(b.evalBefore !== undefined ? { evalBefore: b.evalBefore } : {}),
        ...(b.evalAfterPlayed !== undefined ? { evalAfterPlayed: b.evalAfterPlayed } : {}),
        // No userReason — this is passive analysis.
      },
      source: 'auto-analysis',
      shouldCount: opts.learned,
      // NO BEST MOVE → NOT A VERDICT (C2). Without `bestSan` the attributor
      // never runs and the classifier can only read the board after the move,
      // so the tag is the best it could do and is marked for re-attribution
      // when the deep dive lands the engine's move. A `%eval` import is exactly
      // this shape; it used to latch `other` for good.
      attributionPending: b.bestSan === undefined,
      context: {
        fen: b.fen,
        studentSeat: opts.playerColor,
        playedSan: b.playedSan,
        bestSan: b.bestSan,
        cpLoss: b.cpLoss,
        ...(b.grade ? { grade: b.grade } : {}),
        gamePhase: b.gamePhase,
        moveNumber: b.moveNumber,
        openingId: opts.openingId,
        openingName: opts.openingName,
        sourceGameId: opts.sourceGameId,
        // Dated by the game it was played in, never by when it was read.
        ...(opts.playedAt !== undefined ? { playedAt: opts.playedAt + plyOfFen(b.fen) } : {}),
        ...(b.prompted ? { prompted: true } : {}),
      },
    });
    if (result.classification && result.classification.tag !== 'none') classified += 1;
    if (result.logged) logged += 1;
    // THE 23% BUCKET, MADE READABLE (2026-09-20). A slip that lands on `other`
    // is one the app could not name, and section 14 exists to shrink that set —
    // but on the first four prod games after it shipped, none of its three
    // detectors fired. `why` says which GATE stopped each one; emitting it here
    // (once per unnamed slip, never for a named one) is what lets an audit read
    // the real population instead of a guess. The reasons are diagnostic
    // strings, never spoken.
    const why = result.classification?.why ?? [];
    if (result.classification?.tag === 'other' && why.length > 0) {
      void logAppAudit({
        kind: 'misconception-captured',
        category: 'subsystem',
        source: 'autoAnalyzeGame.unnamedSlip',
        summary: `unnamed slip at ${b.playedSan} (move ${b.moveNumber ?? '?'}) — section 14 declined: ${why.join(' | ')}`,
        fen: b.fen,
      });
    }
  }

  // AND THE POSITIVE HALF OF THE SAME GAME. Both halves are captured by ONE
  // service call so a surface never has to know there are two — the caller
  // walks the game once and hands over both sets. Keeping this here rather
  // than in the component is also what stops a UI surface importing a fact
  // computer directly (surfaceComposition.scan).
  let capabilitiesHeld = 0;
  if (opts.capabilityPlies?.length) {
    for (const [plyIndex, ply] of opts.capabilityPlies.entries()) {
      if (plyIndex > 0 || blunders.length > 0) await opts.betweenRows?.();
      capabilitiesHeld += await recordCapabilityEvidence({
        profileId: MAIN_PROFILE_ID,
        ...plyScoringArgs(ply, opts.playerColor),
        studentSeat: opts.playerColor,
        origin: 'review',
        // Unaided by default — this sweep runs afterwards over what they did
        // alone. EXCEPT where Learn announced the moment first (T3, 2026-09-20):
        // the game record carries those plies, and a find there is prompted.
        prompted: ply.prompted ?? false,
        ...(ply.steered ? { steered: true } : {}),
        // In move order within the game: one ms per ply keeps a stable order.
        ...(opts.playedAt ? { playedAt: opts.playedAt + plyIndex } : {}),
        ...(opts.sourceGameId ? { sourceGameId: opts.sourceGameId } : {}),
      });
    }
    if (capabilitiesHeld > 0) void logAppAudit({
      kind: 'coach-surface-migrated',
      category: 'subsystem',
      source: 'capabilityEvidence.recordCapabilitiesShown',
      summary: `game ${opts.sourceGameId ?? '?'}: ${capabilitiesHeld} tested-skill rows from ${opts.capabilityPlies.length} moves`,
      details: JSON.stringify({ origin: 'review', gameId: opts.sourceGameId ?? null, rows: capabilitiesHeld, moves: opts.capabilityPlies.length }),
    });
  }
  return { classified, logged, capabilitiesHeld, reattributed: 0, countedUpgraded: 0 };
}

/** Populate the Thinking-Errors bucket from a game's ALREADY-COMPUTED
 *  annotations — the missing BULK faucet (David 2026-06-11: "I still am not
 *  getting thinking errors"). The interactive review walk + the live coach
 *  game + the manual "add to weaknesses" button were the ONLY writers to
 *  `misconceptionTags`, so importing + analyzing a library filled
 *  `mistakePuzzles` (Mistakes/Weaknesses) but never the Thinking-Errors tab.
 *  Now that classification is deterministic and free (no LLM), every analyzed
 *  game can tag its blunders/mistakes here too — covering POSITIONAL slips the
 *  tactical-only mistakePuzzle gate deliberately drops.
 *
 *  `learned: false` (display-only): the misconception TALLY doesn't feed the
 *  formal weakness profile (the same games' `mistakePuzzles` already represent
 *  them — counting both would double-count). But it DOES now persist a drillable
 *  `mistakePuzzle` for every blunder/mistake — including the POSITIONAL ones the
 *  tactical gate in `generateMistakePuzzlesFromGame` drops — so every thinking
 *  error lands in the same weakness-puzzle pool My Mistakes / My Weaknesses
 *  drill (David 2026-06-11: "all of these need to go into the my weaknesses
 *  puzzles"). The puzzle persistence is idempotent by position (so it runs every
 *  time and back-fills already-tagged games); the misconception LOGGING is
 *  once-per-game, and a later pass owes the game only what a first pass could
 *  not do (see `SweepOptions`).
 *
 *  🔒 THE ONE WRITER (C1, C2 — WO-STANDARD-01, 2026-09-22). This sweep is the
 *  only thing that writes a game's record; the review page's capture button
 *  routes here too. It used to race the component's `learned: true` +
 *  `capabilityPlies` capture and always won, so a reviewed imported game got
 *  `counted: false` rows, no held rows, and the button read "already" — green
 *  was unreachable for every import-and-review student. And once it had
 *  written, `hasMisconceptionsForGame` returned early forever, so a `%eval`
 *  import tagged before its deep dive (no best move → `other`) was never
 *  re-attributed when the best move landed. */
interface SweepOptions {
  /** The STUDENT IS REVIEWING this game (the review page's mount and its
   *  capture button). Rows COUNT toward the weakness profile, batch-written
   *  `counted: false` rows are upgraded, and the positive half — every clean
   *  ply the board posed a question on — is recorded as capability evidence
   *  (once per game). The batch sweep never passes this: a library import is
   *  not a decision about which lines the student knows. */
  reviewed?: boolean;
  /** A discrete student event that adds evidence — a game finishing (Play or Learn) or a
   *  Review opening. After the record is written, the teaching-effect door
   *  runs once (`teachingEffectService`). The batch sweep never passes it. */
  reportEffects?: 'game-finished' | 'review-opened';
  /** A finished Play game: after the record, deepen its analysis and pre-build
   *  its review narration (`gameAnalysisService.prepareReview`), so opening
   *  the review neither re-searches every ply nor builds the narration twice
   *  (review-load trace 2026-10-02: Play games were saved at depth 10). */
  prepareReview?: boolean;
  /** A background pass's hand-back between rows (`AutoAnalyzeOptions.betweenRows`). */
  betweenRows?: () => Promise<void>;
}

/** Which username identifies the student in this game's headers — the
 *  profile's, per source; coach games infer the seat from "Stockfish Bot". */
export function usernameForGame(game: GameRecord): string | undefined {
  const prefs = useAppStore.getState().activeProfile?.preferences;
  return game.source === 'chesscom' ? prefs?.chessComUsername
    : game.source === 'lichess' ? prefs?.lichessUsername
    : undefined;
}

/**
 * THE MIRROR OF THE BLUNDER BUILDER — the plies it throws away, from a game's
 * ANNOTATIONS. The one builder for the positive half on the record path (the
 * component-shaped copy in `GameReviewWeaknessCapture` is gone; two mirrors of
 * one filter drift). A ply that was not a mistake is handed to
 * `capabilitiesShown`, which decides whether anything was DEMONSTRATED — the
 * board must have posed the question and the move must have answered it —
 * so most plies yield nothing and that is correct. `cpLoss` is Stockfish's
 * own number or null (an unmeasurable ply is never read as clean).
 */
/** A FINISHED game's whole record: the bad-habit scan, its drillable
 *  puzzles, the weakness profile they feed, and the slip/capability record
 *  from its annotations. One entry, owned here, so a surface that saves a game composes
 *  none of the record itself (the surface-composition ceiling). Fire and
 *  forget: each step swallows its own failure — the next sweep catches up. */
export function recordFinishedGame(
  gameId: string,
  profile: UserProfile,
  sweep: SweepOptions,
  /** The game's graded moves as played, for the bad-habit scan. */
  moves: ReadonlyArray<{ classification: string | null; san: string }>,
): void {
  // Dynamic: the coach feature service is heavy and needed only here.
  void import('./coachFeatureService').then((m) => m.detectBadHabitsFromGame([...moves], profile)).catch(() => undefined);
  void generateMistakePuzzlesFromGame(gameId)
    // Dynamic: the weakness analyzer is a full-library scan, needed only here.
    .then(() => import('./weaknessAnalyzer').then((m) => m.computeWeaknessProfile(profile)))
    .catch(() => undefined);
  void autoAnalyzeGameMisconceptions(gameId, undefined, sweep).catch(() => undefined);
}

/** THE REVIEW'S RECORD, beside the finished game's (C1): the student opened
 *  this game, so its slips COUNT and its clean plies are held. The puzzle sweep
 *  runs first so the record's puzzles dedupe against the tactical ones it made.
 *  Not tied to the screen (review audit 2026-10-21): the sweep's engine reads
 *  are background reads that wait for the walk to go quiet, so a student who
 *  closes the review before then still has the review on the record — the
 *  component used to skip it on unmount. Returns the puzzles the sweep made. */
export async function recordReviewedGame(game: GameRecord, playerRating: number): Promise<number> {
  const username = usernameForGame(game);
  let made = 0;
  try { made = await generateMistakePuzzlesFromGame(game.id, username, playerRating); } catch { /* the record still runs */ }
  try { await autoAnalyzeGameMisconceptions(game.id, username, { reviewed: true, reportEffects: 'review-opened' }); } catch { /* best-effort */ }
  return made;
}

/** THE reason the engine's move beat the one played, read off the two lines a
 *  flagged ply keeps (best line vs played line, each with its eval), as the
 *  skill it posed — or null when the ply kept no lines, the student played the
 *  best move, or no reason accounts for the gap. */
function reasonPosedFromAnnotation(fen: string, ann: MoveAnnotation, prevCapture: PrevCaptureContext | null): { tag: MisconceptionTagId; posedImportance: number } | null {
  if (ann.bestMoveEval == null || ann.evaluation == null) return null;
  // A mate in one keeps no continuation after the best move; it still has a line.
  if (!ann.bestMove || !ann.pv?.afterPlayed.length || (!ann.pv.afterBest.length && storedMate(ann.bestMoveEval) === null)) return null;
  let playedUci: string;
  let bestSan: string;
  try {
    const c = new Chess(fen);
    const m = c.move(ann.san);
    playedUci = `${m.from}${m.to}${m.promotion ?? ''}`;
    bestSan = new Chess(fen).move({ from: ann.bestMove.slice(0, 2), to: ann.bestMove.slice(2, 4), promotion: ann.bestMove[4] }).san;
  } catch { return null; }
  if (playedUci === ann.bestMove) return null;
  const r = decisiveReason({
    // The record is read in review, where the prepared move is named.
    namesStudentMoves: true,
    fenBefore: fen, san: bestSan, seat: 'student', prevCapture,
    // The reads are the BEST move's: the stored fan before it, and nothing
    // after it (the record kept the played move's continuation, not its).
    reads: { before: storedFanBefore(ann, playedUci), after: [], passBefore: [], passAfter: [] },
  });
  return reasonPosed(r);
}

/** A book question is a real decision: at the green bar. */
const BOOK_POSED = 80;

/** The openings DB has a continuation from the game's position before ply
 *  `fenIndex` (its moves are `sanAt` 0..fenIndex-1). */
function inBook(sanAt: ReadonlyMap<number, string>, fenIndex: number): boolean {
  const prefix: string[] = [];
  for (let k = 0; k < fenIndex; k += 1) { const sn = sanAt.get(k); if (!sn) return false; prefix.push(sn); }
  try { return findContinuationsAtPly(prefix).size > 0; } catch { return false; }
}

/** One analysed ply's scoring arguments — the ONE mapping the record, the
 *  population calibration and the refit share, so a field a ply carries is
 *  never dropped by a copy (the calibration copied four fields by hand). */
export function plyScoringArgs(ply: CapabilityPly, moverColor: 'white' | 'black'): CapabilityMoveArgs {
  return {
    fenBefore: ply.fenBefore,
    playedSan: ply.playedSan,
    moverColor,
    cpLoss: ply.cpLoss,
    ...(ply.alsoPosed ? { alsoPosed: ply.alsoPosed } : {}),
    ...(ply.bestSan ? { bestSan: ply.bestSan } : {}),
    ...(ply.historySans ? { historySans: ply.historySans } : {}),
    ...(ply.shotLine ? { shotLine: ply.shotLine } : {}),
  };
}

/** The game's own moves from ply `fenIndex` (the move played first), UCI. */
function gameLineAt(sanAt: ReadonlyMap<number, string>, fens: readonly string[], fenIndex: number): string[] | undefined {
  const sans: string[] = [];
  for (let k = fenIndex; k < Math.min(fens.length - 1, fenIndex + GAME_LINE_PLIES); k += 1) {
    const sn = sanAt.get(k);
    if (!sn) break;
    sans.push(sn);
  }
  return gameLineFrom(fens[fenIndex], sans);
}

export function capabilityPliesFromAnnotations(
  annotations: readonly MoveAnnotation[],
  playerColor: 'white' | 'black',
  fens: readonly string[],
  /** 1-based plies the coach announced first (`GameRecord.promptedPlies`). */
  promptedPlies: readonly number[] = [],
  /** 1-based plies the coach steered into (`GameRecord.steeredPlies`). */
  steeredPlies: readonly number[] = [],
): CapabilityPly[] {
  const prompted = new Set(promptedPlies);
  const steered = new Set(steeredPlies);
  const out: CapabilityPly[] = [];
  const sanAt = new Map<number, string>();
  for (const a of annotations) sanAt.set((a.moveNumber - 1) * 2 + (a.color === 'black' ? 1 : 0), a.san);
  // The capture run before each ply (`captureRun`): a recapture is read off
  // what was taken, never off the SAN alone.
  const runBefore: (PrevCaptureContext | null)[] = [];
  let run: PrevCaptureContext | null = NO_PREV_CAPTURE;
  for (let k = 0; k < fens.length; k++) {
    runBefore.push(run);
    const san = sanAt.get(k);
    try { run = run && san ? afterCapture(run, new Chess(fens[k]).move(san)) : null; } catch { run = null; }
  }
  for (const ann of annotations) {
    if (ann.color !== playerColor) continue;
    const fenIndex = (ann.moveNumber - 1) * 2 + (ann.color === 'black' ? 1 : 0);
    if (fenIndex < 0 || fenIndex >= fens.length) continue;
    // THE REASON, BOTH WAYS (2026-10-17): where the deep dive kept the best
    // line and the played line, the reason the best move was better is a
    // question this board posed — held when they found it, broken when they
    // did not (`recordCapabilityEvidence` decides from the cost).
    const reasonAsked = reasonPosedFromAnnotation(fens[fenIndex], ann, runBefore[fenIndex] ?? null);
    // STILL IN THE BOOK (2026-10-20, David's heat map: "Left theory early"
    // could only be failed): the position is in the openings DB, so the board
    // asked whether the student knows a book move — the SAME question the
    // record's left-book-early detector asks (`findContinuationsAtPly`, the
    // same window). Held or broken from the cost.
    const bookAsked = fenIndex >= BOOK_FROM_PLY && fenIndex < OPENING_PLIES && inBook(sanAt, fenIndex)
      ? { tag: 'left-book-early' as const, posedImportance: BOOK_POSED } : null;
    const bestSan = ann.bestMove ? uciToSan(fens[fenIndex], ann.bestMove) || undefined : undefined;
    const bestLine = bestLineOf(ann);
    // WHAT THIS BOARD ASKED, whatever the move cost (2026-10-22). A costly ply
    // used to ride without these, so the questions the position posed — the
    // shot, their threat, the king, the file — were posed only when the move
    // was clean: a missed fork could break the fork skill as an inaccuracy
    // and never as a mistake or a blunder, and the population refit read
    // "your fork" as held 100% at every rating. Live play has always posed
    // them on every move (`discussionPractice`); the slip still breaks only
    // the skill it is filed under (`capabilityOutcomes`).
    // THE QUIET SET-UP, posed off the flag analysis read on EVERY move (never
    // off the best line, which only costly moves keep: posed from it, the row
    // could only ever be missed). A game analysed before the flag poses none.
    const setUpAsked = ann.quietSetUp ? { tag: 'missed-set-up' as const, posedImportance: SET_UP_POSED } : null;
    const alsoPosed = [...(reasonAsked ? [reasonAsked] : []), ...(bookAsked ? [bookAsked] : []), ...(setUpAsked ? [setUpAsked] : []), ...positionPosed(fens[fenIndex], {
      bestSan,
      ...(bestLine ? { bestLine } : {}),
      lastMove: fenIndex > 0 && sanAt.has(fenIndex - 1)
        ? { fenBefore: fens[fenIndex - 1], san: sanAt.get(fenIndex - 1) as string }
        : undefined,
    })];
    // A COSTLY PLY BREAKS ITS OWN SKILL (2026-10-18). Mistakes used to be
    // skipped here, so an imported game could prove a skill but never break
    // it — a green that a recurring slip could not undo. Now the ply rides
    // with its best move and history, and `recordCapabilityEvidence` breaks
    // only the skill the slip is filed under.
    if (ann.classification === 'blunder' || ann.classification === 'mistake') {
      const history: string[] = [];
      for (let k = 0; k <= fenIndex; k += 1) { const sn = sanAt.get(k); if (!sn) break; history.push(sn); }
      if (bestSan && history.length === fenIndex + 1) {
        out.push({ fenBefore: fens[fenIndex], playedSan: ann.san, cpLoss: measuredCpLoss(ann), prompted: prompted.has(fenIndex + 1), ...(steered.has(fenIndex + 1) ? { steered: true } : {}), bestSan, historySans: history, alsoPosed, ...(bestLine ? { shotLine: bestLine } : {}) });
      }
      continue;
    }
    // A CLEAN MOVE's shot is named off what the game then did: the move played
    // and the game's own next moves (a deflection that was found, then cashed).
    const gameLine = gameLineAt(sanAt, fens, fenIndex);
    out.push({
      fenBefore: fens[fenIndex],
      playedSan: ann.san,
      cpLoss: measuredCpLoss(ann),
      prompted: prompted.has(fenIndex + 1),
      ...(steered.has(fenIndex + 1) ? { steered: true } : {}),
      alsoPosed,
      ...(gameLine ? { shotLine: gameLine } : {}),
    });
  }
  return out;
}

/** ONE WRITER PER GAME AT A TIME (#130). A pass reads what the game's record
 *  holds and writes what is missing, so two passes over one game at once both
 *  read "nothing yet" and both write it — David's record, 2026-10-20: one
 *  game's slips filed 24 times in four seconds. Every caller (the review, a
 *  finished game, the batch sweep, the boot and library backfills) reaches the
 *  record through this queue, so no two can race. */
const recordWriters: KeyedQueue = new Map();

export async function autoAnalyzeGameMisconceptions(
  gameId: string,
  username?: string,
  opts: SweepOptions = {},
): Promise<AutoAnalyzeResult> {
  if (opts.reportEffects || opts.prepareReview) {
    const { reportEffects, prepareReview, ...rest } = opts;
    const r = await autoAnalyzeGameMisconceptions(gameId, username, rest);
    if (reportEffects) void reportTeachingEffects(reportEffects).catch(() => undefined);
    if (prepareReview) {
      // Dynamic: gameAnalysisService imports this module.
      void import('./gameAnalysisService')
        .then((m) => m.prepareReview(gameId, 'play-end'))
        .catch(() => undefined);
    }
    return r;
  }
  return oneAtATime(recordWriters, gameId, () => writeGameRecord(gameId, username, opts));
}

/**
 * AN OLD GAME GETS ITS LINES (WO-MOTIFS-01 M3d). Games analysed before the
 * sweep kept the line after the best move have none (0 of 415 on a real
 * 950-game record), so their record could never name a deflection, an x-ray
 * or a pawn run. The refinement search that named each best move stored its
 * line in the device's engine cache (`positionEvals.pv`) — read from there, no
 * engine run, only where the cached line starts with the stored best move,
 * and persisted on the game so the review and the attributor read it too.
 */
async function withCachedBestLines(game: GameRecord): Promise<GameRecord> {
  const anns = game.annotations ?? [];
  const wanted: Array<{ at: number; fenIndex: number }> = [];
  anns.forEach((a, at) => {
    if (!a.bestMove || (a.pv?.afterBest.length ?? 0) > 0) return;
    if (a.classification !== 'inaccuracy' && a.classification !== 'mistake' && a.classification !== 'blunder') return;
    wanted.push({ at, fenIndex: (a.moveNumber - 1) * 2 + (a.color === 'black' ? 1 : 0) });
  });
  if (wanted.length === 0) return game;
  const fens = replayPgnToFens(game.pgn);
  const keyed = wanted.filter((w) => w.fenIndex >= 0 && w.fenIndex < fens.length);
  const hits = await lookupPositionEvals(keyed.map((w) => fens[w.fenIndex]), 1).catch(() => new Map<number, never>());
  let filled = 0;
  const next = [...anns];
  keyed.forEach((w, k) => {
    const hit = hits.get(k);
    const a = next[w.at];
    if (!hit?.pv || hit.pv.length < 2 || hit.pv[0] !== a.bestMove) return;
    next[w.at] = { ...a, pv: { afterPlayed: a.pv?.afterPlayed ?? [], afterBest: hit.pv.slice(1), depth: Math.min(a.pv?.depth ?? hit.depth, hit.depth) } };
    filled += 1;
  });
  if (filled === 0) return game;
  await db.games.update(game.id, { annotations: next }).catch(() => undefined);
  return { ...game, annotations: next };
}

/** One pass over one game's record — only ever run through `recordWriters`. */
async function writeGameRecord(gameId: string, username: string | undefined, opts: SweepOptions): Promise<AutoAnalyzeResult> {
  const empty = NO_RESULT;

  const stored = await db.games.get(gameId);
  if (!stored) return empty;
  // 🔒 A DEMO GAME NEVER WRITES INTO THE STUDENT'S RECORD (D5, 2026-09-22).
  // The readers exclude `sample-*` rows too, but the honest fix is that they
  // are never written: a seeded fixture has nothing to say about this student.
  if (isFixtureGame(stored)) return empty;
  const game = await withCachedBestLines(stored);
  const annotations = game.annotations ?? [];
  if (annotations.length === 0) return empty;
  const playerColor = determinePlayerColor(game, username ?? usernameForGame(game));
  if (!playerColor) return empty;
  const fens = replayPgnToFens(game.pgn);
  if (fens.length < 2) return empty;
  // SAN history for the fundamentals attributor (fens[i] is the position
  // BEFORE move i, so the history through move i is sans[0..i]).
  let sans: string[] = [];
  try { const c = new Chess(); c.loadPgn(game.pgn); sans = c.history(); } catch { sans = []; }
  // The incoming half of each motif, once per revision (stamped), before any
  // early return so a clean game records the threats it parried too.
  await recordThreatHalf(game, playerColor, fens);

  const blunders: BlunderForAnalysis[] = [];
  // THE MISS HALF READS THE SAME PROMPTED PLIES AS THE FIND HALF (WO-LEARN-
  // FOCUS-01): a slip at a moment the coach announced is filed, never counted.
  const promptedAt = new Set(game.promptedPlies ?? []);
  for (const ann of annotations) {
    if (ann.color !== playerColor) continue;
    // EVERY GRADED SLIP, INACCURACIES TOO (David 2026-10-18: "capture all
    // mistakes and inaccuracies"). A strong player loses to a run of small
    // leaks; recording only the big ones left their heat map grey. An
    // inaccuracy is a half-weight slip (`slipWeight`).
    if (ann.classification !== 'blunder' && ann.classification !== 'mistake' && ann.classification !== 'inaccuracy') continue;
    // fens[0] = start; a move's BEFORE-position index is (moveNumber-1)*2 (+1 for black).
    const fenIndex = (ann.moveNumber - 1) * 2 + (ann.color === 'black' ? 1 : 0);
    if (fenIndex < 0 || fenIndex >= fens.length) continue;
    const fen = fens[fenIndex];
    blunders.push({
      fen,
      ...(promptedAt.has(fenIndex + 1) ? { prompted: true } : {}),
      playedSan: ann.san,
      bestSan: ann.bestMove ? uciToSan(fen, ann.bestMove) : undefined,
      // 🔒 STOCKFISH'S OWN NUMBER, NEVER ONE INFERRED FROM THE LABEL (David
      // 2026-08-10: "Use stockfish as the standard… Stockfish to measure
      // mistake vs inaccuracy"). This read `ann.classification === 'blunder' ?
      // 350 : 175` — the CLASSIFICATION deciding the measurement it was derived
      // from, which is backwards, and which then flowed on as if measured into
      // the misconception classifier, the mistake puzzles and the weakness
      // spine. Every "blunder" in the app's history was recorded as costing
      // exactly 350 centipawns.
      //
      // The real delta is already stored on the annotation: `bestMoveEval` is
      // what the position was worth had the engine's move been played, and
      // `evaluation` is what it is worth after the move actually played. Both
      // are White-POV, so flipping to the mover gives what they gave up.
      //
      // The band midpoint survives ONLY as a fallback for annotations written
      // before `bestMoveEval` existed (`gameNeedsAnalysis` re-analyses those, so
      // it drains). Mate scores are measured through `capEval` (see
      // `measuredCpLoss`), never sent here.
      cpLoss: measuredCpLoss(ann) ?? (ann.classification === 'blunder' ? 350 : ann.classification === 'inaccuracy' ? 70 : 175),
      grade: ann.classification,
      gamePhase: classifyPhase(fen, { fullMove: ann.moveNumber }),
      moveNumber: ann.moveNumber,
      ...(sans.length > fenIndex ? { historySans: sans.slice(0, fenIndex + 1) } : {}),
      // Pre-move eval (mover POV, centipawns) so the persisted mistakePuzzle can
      // fill the "Errors by Situation" panel (loop audit 2026-09-09: this path's
      // puzzles carried a null evalBefore and dropped out of the panel).
      // `bestMoveEval` is the White-POV value of the position with best play —
      // i.e. what it was worth before the move; flip to the mover, skip mate
      // sentinels (a six-figure number is not an eval to threshold at ±100cp).
      ...(ann.bestMoveEval != null && !isMateEval(ann.bestMoveEval)
        ? { evalBefore: Math.round(ann.bestMoveEval * (ann.color === 'white' ? 1 : -1)) }
        : {}),
      // AND THE EVAL AFTER THE MOVE (WO-4 J2, 2026-09-19). `BlunderForAnalysis`
      // has carried `evalAfterPlayed` since the eval-gated fundamentals landed,
      // the review path and the interactive capture both fill it, and the
      // annotation has the number (`evaluation`) — but this builder never passed
      // it. `botched-conversion` (#33) gates on evalBefore AND evalAfterPlayed
      // with no PV, so on the RECORDING path — every imported and every finished
      // coach game — a student who threw a won position away was never filed
      // under it: measured 0 of 154 flagged moves across 47 real amateur games
      // before this line, with the detector sitting there the whole time. Same
      // POV flip and mate-sentinel skip as evalBefore, so the two are one unit.
      // ONE MOVE, ONE COST: with a recorded one-search cost, the after-eval is
      // the before-eval less that cost (the review verdict's own figure).
      ...(ann.evaluation != null && !isMateEval(ann.evaluation)
        ? { evalAfterPlayed: typeof ann.costCp === 'number' && ann.bestMoveEval != null && !isMateEval(ann.bestMoveEval)
          ? Math.round(ann.bestMoveEval * (ann.color === 'white' ? 1 : -1)) - ann.costCp
          : Math.round(ann.evaluation * (ann.color === 'white' ? 1 : -1)) }
        : {}),
      // AND THE ENGINE LINES (2026-09-20) — the same defect as the two blocks
      // above, one field over, and it is what the section-14 reading actually
      // found. `calculation-depth` (#34) needs a punishing PV of >= 3 plies and
      // that the punishment NOT be immediate; the annotation carries the lines
      // (`ann.pv`, persisted by the review's deep dive at a flagged ply) and
      // this builder never passed them. So on the RECORDING path the detector
      // saw an EMPTY pv and declined every time — the muted prod loop audit
      // printed `calculation-depth: punishing PV is 0 plies, needs 3` on every
      // unnamed slip it met. Zero, not two: the gate was never tight, the input
      // was absent, and widening the threshold could not have moved it.
      // The annotation stores UCI; the attributor reads SAN (same conversion
      // the review path does at coachFeatureService.ts:1449).
      ...(ann.pv?.afterPlayed.length
        ? { pvAfterPlayed: pvUciToSan(fens[fenIndex + 1] ?? fen, ann.pv.afterPlayed) }
        : {}),
      ...(ann.pv?.earlierPlayed?.length
        ? { pvAfterPlayedEarlier: pvUciToSan(fens[fenIndex + 1] ?? fen, ann.pv.earlierPlayed) }
        : {}),
      ...(ann.pv?.afterBest.length
        ? { pvAfterBest: pvUciToSan(fen, ann.pv.afterBest) }
        : {}),
    });
  }
  if (blunders.length === 0) {
    // Nothing to file — but a REVIEWED clean game still owes its positive half:
    // forty clean plies answer forty questions, and "they didn't blunder" only
    // becomes evidence once `capabilitiesShown` says the board asked.
    if (!opts.reviewed) return empty;
    return { ...empty, capabilitiesHeld: await recordPositiveHalf(game, playerColor, fens) };
  }

  // Persist a drillable mistakePuzzle for each blunder — incl. the positional
  // ones the tactical gate drops — deduped by position against this game's
  // existing puzzles (the tactical ones the analyze pipeline already made). One
  // indexed query + one bulkAdd; idempotent, so it runs every call and catches
  // up already-tagged games.
  //
  // WITH THE GAME'S OWN PROVENANCE (C9, 2026-09-22). This used to hand the
  // builder only the id, and the builder filled in 'coach' / null / null — so
  // every analysed chess.com import's slips read source "Coach", opponent
  // "Unknown", date = the import day. A master game resolves to null and
  // writes nothing: it is nobody's slip.
  const from = mistakeProvenanceFromGame(game, playerColor);
  // An imported library's inaccuracies are leaks to RECORD, not puzzles: a
  // half-pawn choice has no single move to find, and a 300-game import would
  // bury My Mistakes under them. The drill pool stays mistakes and blunders.
  if (from) await persistMistakePuzzlesForBlunders(gameId, blunders.filter((b) => b.grade !== 'inaccuracy'), from, playerColor);

  // The dossier "builds on each game" (P7, David 2026-09-08): a freshly analyzed
  // game changed the weakness picture, so recompute the persistent snapshot.
  // THROTTLED (fire-and-forget) so a library SWEEP — one call per game — collapses
  // to ~one refresh per window instead of N stacked full-library scans (the
  // 2026-09-08 perf fix); the dossier read path is SWR anyway, so a slightly
  // delayed snapshot is fine.
  void import('./studentDossier').then((m) => m.refreshStudentDossierThrottled()).catch(() => undefined);

  // A GAME READ UNDER OLDER RULES IS READ AGAIN (2026-10-18). Once-per-game
  // meant a new question the board can pose (the skills that could only be
  // failed) never reached a game that already had rows, so the 300 analysed
  // games kept every one of those tiles grey. Behind the revision, this
  // sweep's own rows for the game are replaced; live-play rows are kept.
  if (game.positiveHalfRev !== POSITIVE_HALF_REV) {
    // The motif rows ride their own revision (`recordThreatHalf`).
    await db.capabilityEvidence.where('sourceGameId').equals(gameId).filter((r) => r.origin === 'review' && !THREAT_MOTIF_TAGS.has(r.tag)).delete();
  }
  const existing = await db.misconceptionTags.where('sourceGameId').equals(gameId).toArray();
  if (existing.length === 0) {
    // FIRST PASS over this game: the tally, and the positive half through the
    // SAME recorder loop. The positive half no longer waits for a review
    // (David 2026-10-13: "Green also needs to come from analyzed games") —
    // the board posed the question and the student answered it in a real
    // game; opening Review changes neither. Live play may already have
    // recorded that half under this game id; then it is not recorded twice.
    const positive = !(await hasCapabilityEvidenceForGame(gameId))
      ? capabilityPliesFromAnnotations(annotations, playerColor, fens, game.promptedPlies ?? [], game.steeredPlies ?? [])
      : undefined;
    const first = await autoAnalyzeBlunders(blunders, {
      openingId: game.openingId ?? undefined,
      sourceGameId: gameId,
      learned: !!opts.reviewed,
      // The game's date dates BOTH halves: its slips and its answers.
      playedAt: gamePlayedAt(game),
      playerColor,
      ...(positive ? { capabilityPlies: positive } : {}),
      ...(opts.betweenRows ? { betweenRows: opts.betweenRows } : {}),
    });
    await stampPositiveHalf(gameId);
    return first;
  }

  // A LATER PASS. The tally exists and is never written twice; what this pass
  // may still owe the game is exactly what the first pass could not do:
  //  • rows tagged with no best move, now that the deep dive landed one (C2);
  //  • the count-against upgrade, now that the student has reviewed the game
  //    (C1);
  //  • the positive half, for a game whose first pass ran before it was
  //    recorded on analysis (2026-10-13) — once per game, guarded inside.
  const reattributed = await reattributePending(existing, blunders, gameId, opts.betweenRows);
  // A SLIP THE RECORD NEVER HAD (2026-10-18): the first pass recorded only
  // mistakes and blunders, so a game analysed before inaccuracies were
  // recorded keeps its small leaks off the record until this pass writes
  // them — once each, matched by the board and the move.
  const missing = blunders.filter((b) => !existing.some((r) => r.fen === b.fen && r.playedSan === b.playedSan));
  if (missing.length > 0) {
    await autoAnalyzeBlunders(missing, { openingId: game.openingId ?? undefined, sourceGameId: gameId, playerColor, learned: !!opts.reviewed, playedAt: gamePlayedAt(game), ...(opts.betweenRows ? { betweenRows: opts.betweenRows } : {}) });
  }
  let countedUpgraded = 0;
  if (opts.reviewed) countedUpgraded = await upgradeToCounted(existing);
  const capabilitiesHeld = await recordPositiveHalf(game, playerColor, fens, opts.betweenRows);
  await stampPositiveHalf(gameId);
  if (reattributed > 0 || countedUpgraded > 0) emitWeaknessModelChanged();
  return { ...empty, reattributed, countedUpgraded, capabilitiesHeld };
}

/** The student's moves of an analysed game as `threatAnswersForGame` reads
 *  them: the position, the previous student turn, the engine's grade of the
 *  reply (mover's seat) and whether the coach announced it first. Pure. */
export function threatPliesFromAnnotations(
  annotations: readonly MoveAnnotation[],
  playerColor: 'white' | 'black',
  fens: readonly string[],
  promptedPlies: readonly number[] = [],
  steeredPlies: readonly number[] = [],
): ThreatPly[] {
  const prompted = new Set(promptedPlies);
  const steered = new Set(steeredPlies);
  const plies: ThreatPly[] = [];
  let prevFen: string | null = null;
  for (const ann of annotations) {
    if (ann.color !== playerColor) continue;
    const fenIndex = (ann.moveNumber - 1) * 2 + (ann.color === 'black' ? 1 : 0);
    if (fenIndex < 0 || fenIndex >= fens.length) continue;
    const sign = ann.color === 'white' ? 1 : -1;
    plies.push({
      fen: fens[fenIndex],
      prevFen,
      playedSan: ann.san,
      prompted: prompted.has(fenIndex + 1),
      ...(steered.has(fenIndex + 1) ? { steered: true } : {}),
      engine: {
        evalBeforeCp: ann.bestMoveEval != null && !isMateEval(ann.bestMoveEval) ? Math.round(ann.bestMoveEval * sign) : null,
        cpLoss: measuredCpLoss(ann),
      },
    });
    prevFen = fens[fenIndex];
  }
  return plies;
}

/**
 * THE INCOMING HALF OF EACH MOTIF for an analysed game (OS-4): at every
 * student turn where the opponent's fork, pin, skewer, discovery, mate threat
 * or trap stood, the reply is held or broken — graded by the board AND the
 * engine the annotation already carries (`threatAnswersForGame`). Once per
 * `THREAT_HALF_REV`: the game's own motif rows are replaced, then stamped.
 * Returns the rows written.
 */
async function recordThreatHalf(game: GameRecord, playerColor: 'white' | 'black', fens: readonly string[]): Promise<number> {
  if (game.threatHalfRev === THREAT_HALF_REV) return 0;
  const plies = threatPliesFromAnnotations(game.annotations ?? [], playerColor, fens, game.promptedPlies ?? [], game.steeredPlies ?? []);
  const answers = threatAnswersForGame(plies).filter((a) => isStudentsMove(a.fen, playerColor, 'capability-evidence', a.playedSan));
  const base = gamePlayedAt(game) ?? Date.now();
  try {
    await db.capabilityEvidence.where('sourceGameId').equals(game.id).filter((r) => r.origin === 'review' && THREAT_MOTIF_TAGS.has(r.tag)).delete();
    if (answers.length > 0) {
      await db.capabilityEvidence.bulkAdd(answers.map((a, i) => ({
        id: `threat-${game.id}-${a.ply}-${i}`,
        profileId: MAIN_PROFILE_ID,
        tag: a.tag,
        outcome: a.outcome,
        fen: a.fen,
        playedSan: a.playedSan,
        posedImportance: a.posedImportance,
        recordedAt: base + a.ply,
        origin: 'review' as const,
        prompted: a.prompted,
        ...(a.steered ? { steered: true as const } : {}),
        sourceGameId: game.id,
      })));
      emitWeaknessModelChanged();
    }
    await db.games.update(game.id, { threatHalfRev: THREAT_HALF_REV });
  } catch {
    return 0;   // a failed write leaves the stamp off, so the next pass retries
  }
  return answers.length;
}

/** The threat half alone, for a game whose other halves are current — what
 *  the boot backfill calls (`misconceptionRulesBackfill`). */
export function recordThreatHalfForGame(gameId: string, username?: string): Promise<number> {
  return oneAtATime(recordWriters, gameId, async () => {
    const game = await db.games.get(gameId);
    if (!game || isFixtureGame(game) || (game.annotations?.length ?? 0) === 0) return 0;
    if (game.threatHalfRev === THREAT_HALF_REV) return 0;
    const playerColor = determinePlayerColor(game, username ?? usernameForGame(game));
    if (!playerColor) return 0;
    const fens = replayPgnToFens(game.pgn);
    if (fens.length < 2) return 0;
    return recordThreatHalf(game, playerColor, fens);
  });
}

/** The game was read for the positive half under the current rules. */
async function stampPositiveHalf(gameId: string): Promise<void> {
  await db.games.update(gameId, { positiveHalfRev: POSITIVE_HALF_REV }).catch(() => undefined);
}

/** The game already holds its HELD half (live play or an earlier sweep). The
 *  incoming-motif rows are their own half (`recordThreatHalf`) and never stand
 *  in for it: a game re-read after a re-price kept its motif rows and would
 *  otherwise skip its held half for good. */
async function hasCapabilityEvidenceForGame(gameId: string): Promise<boolean> {
  return (await db.capabilityEvidence.where('sourceGameId').equals(gameId).filter((r) => !THREAT_MOTIF_TAGS.has(r.tag)).count()) > 0;
}

/** The positive half of an analysed game, ONCE per game, through the one
 *  recorder loop in `autoAnalyzeBlunders` (no slips are passed, only plies). */
async function recordPositiveHalf(game: GameRecord, playerColor: 'white' | 'black', fens: readonly string[], betweenRows?: () => Promise<void>): Promise<number> {
  if (await hasCapabilityEvidenceForGame(game.id)) return 0;
  const plies = capabilityPliesFromAnnotations(game.annotations ?? [], playerColor, fens, game.promptedPlies ?? [], game.steeredPlies ?? []);
  if (plies.length === 0) return 0;
  const r = await autoAnalyzeBlunders([], { sourceGameId: game.id, learned: true, capabilityPlies: plies, playerColor, playedAt: gamePlayedAt(game), ...(betweenRows ? { betweenRows } : {}) });
  return r.capabilitiesHeld;
}

/** Batch-written display-only rows become COUNTED when the student reviews
 *  the game — the review IS the "I know this line" the count-against gate
 *  asks for, exactly as the old capture button claimed for itself. */
async function upgradeToCounted(rows: readonly MisconceptionTagRecord[]): Promise<number> {
  let n = 0;
  for (const row of rows) {
    if (row.counted !== false) continue;
    await db.misconceptionTags.update(row.id, { counted: true });
    n += 1;
  }
  return n;
}

/**
 * RE-ATTRIBUTE the rows that were tagged without a best move, now that the
 * annotation carries one (C2). The classifier is run again with the FULL
 * input — best move, history, engine lines, evals — and its verdict replaces
 * the provisional tag; the row keeps its id, status, spacing and provenance.
 * A row whose annotation still has no best move stays pending. The flag is
 * removed (not set false) so "attributed" stays one shape: absent.
 */
async function reattributePending(
  rows: readonly MisconceptionTagRecord[],
  blunders: readonly BlunderForAnalysis[],
  gameId: string,
  betweenRows?: () => Promise<void>,
): Promise<number> {
  const changes: Array<{ id: string; from: string; to: string; fundamentalId?: string }> = [];
  let read = 0;
  for (const row of rows) {
    // A set-up row is re-read with the row it belongs to (below), never alone.
    if (row.setup) continue;
    // Pending (no best move at capture) OR classified under older rules: a
    // rules change reaches stored auto-analysis rows (2026-10-13).
    const stale = row.source === 'auto-analysis' && row.rulesRev !== MISCONCEPTION_RULES_REV;
    if (row.attributionPending !== true && !stale) continue;
    const b = blunders.find((x) => x.fen === row.fen && x.playedSan === row.playedSan);
    if (!b?.bestSan) {
      // Nothing to re-read it with: a stale row is stamped so the backfill
      // does not revisit it on every boot; a pending one waits for its move.
      if (stale && row.attributionPending !== true) await db.misconceptionTags.update(row.id, { rulesRev: MISCONCEPTION_RULES_REV });
      continue;
    }
    if (read++ > 0) await betweenRows?.();
    const cls = await classifyMisconception({
      fen: b.fen,
      playedSan: b.playedSan,
      bestSan: b.bestSan,
      evalSummary: b.cpLoss === undefined ? undefined : costWords(b.cpLoss),
      gamePhase: b.gamePhase,
      ...(b.historySans ? { historySans: b.historySans } : {}),
      ...(b.pvAfterPlayed ? { pvAfterPlayed: b.pvAfterPlayed } : {}),
      ...(b.pvAfterPlayedEarlier ? { pvAfterPlayedEarlier: b.pvAfterPlayedEarlier } : {}),
      ...(b.pvAfterBest ? { pvAfterBest: b.pvAfterBest } : {}),
      ...(b.evalBefore !== undefined ? { evalBefore: b.evalBefore } : {}),
      ...(b.evalAfterPlayed !== undefined ? { evalAfterPlayed: b.evalAfterPlayed } : {}),
    });
    // The full input was available, so whatever came out IS the verdict: the
    // flag clears either way. The tag moves only when the classifier named
    // something real.
    const named = cls && cls.tag !== 'none' && isMisconceptionTagId(cls.tag);
    await db.misconceptionTags.update(row.id, {
      attributionPending: undefined,
      rulesRev: MISCONCEPTION_RULES_REV,
      bestSan: b.bestSan,
      ...(named ? {
        tag: cls.tag,
        fundamentalId: cls.fundamentalId,
        customLabel: cls.tag === 'other' ? cls.customLabel?.trim() : undefined,
        coachNote: cls.coachNote?.trim() || undefined,
      } : {}),
    });
    if (named) changes.push({ id: row.id, from: row.tag, to: cls.tag, fundamentalId: cls.fundamentalId });
    // COUNT BOTH (David 2026-10-22): the move's set-up row follows the verdict —
    // filed, retagged, or removed when the line no longer opens with one.
    if (named) await syncSetupRow({ ...row, bestSan: b.bestSan }, rows, cls.setupTag);
  }
  if (changes.length > 0) {
    // The decision is observable, not only its effect: an audit can read which
    // provisional tags moved where once the engine's move arrived.
    void logAppAudit({
      kind: 'misconception-captured',
      category: 'subsystem',
      source: 'autoAnalyzeGame.reattributePending',
      summary: `re-attributed ${changes.length} row(s) for ${gameId} once the best move landed: ${changes.map((c) => `${c.from}→${c.to}`).join(', ')}`,
      details: JSON.stringify({ gameId, changes }),
    });
  }
  return changes.length;
}

/** The set-up row of `row`'s move matches the classifier's `setupTag`: added
 *  when the line opens with a set-up and the move has none, retagged when it
 *  names another, removed when the line opens with none. Derived rows only —
 *  a row the student's own slip wrote is never touched here. */
async function syncSetupRow(row: MisconceptionTagRecord, rows: readonly MisconceptionTagRecord[], setupTag: string | undefined): Promise<void> {
  const had = rows.find((x) => x.setup && x.fen === row.fen && x.playedSan === row.playedSan);
  if (!setupTag) {
    if (had) await db.misconceptionTags.delete(had.id);
    return;
  }
  if (had) {
    if (had.tag !== setupTag || had.rulesRev !== MISCONCEPTION_RULES_REV) await db.misconceptionTags.update(had.id, { tag: setupTag, rulesRev: MISCONCEPTION_RULES_REV });
    return;
  }
  await db.misconceptionTags.add({ ...row, id: newMisconceptionId(), tag: setupTag, setup: true, fundamentalId: undefined, customLabel: undefined, attributionPending: undefined, rulesRev: MISCONCEPTION_RULES_REV });
}

/** What the move actually cost, in centipawns, from the MOVER's perspective —
 *  measured by Stockfish rather than read off the label.
 *
 *  Null when it cannot be measured honestly: no stored best-move eval (an
 *  annotation older than that field), or either side of the comparison is a
 *  mate-encoded sentinel, where subtracting produces a number in the tens of
 *  thousands that is not a cost. Callers fall back explicitly. */
export function measuredCpLoss(ann: MoveAnnotation): number | null {
  // The one-search cost the review verdict speaks, when the analysis settled it.
  if (typeof ann.costCp === 'number') return ann.costCp;
  const after = ann.evaluation;
  const best = ann.bestMoveEval;
  if (after === null || best === null || best === undefined) return null;
  const moverSign = ann.color === 'white' ? 1 : -1;
  // Both are White-POV. Flipped to the mover, "best minus actual" is what the
  // move gave up; clamped at zero because a move that BEAT the shallow best-move
  // eval has cost nothing.
  //
  // A MATE score is measured too, through the accuracy formula's own cap
  // (`capEval`, mate = 1500): returning null here sent every missed mate to the
  // label fallback, so Qxd7+ with exf8=R# on the board was recorded as costing
  // exactly 350 (2026-10-13). The cap keeps a six-figure sentinel out of the
  // number while saying what the mate was worth.
  return Math.max(0, (capEval(best) - capEval(after)) * moverSign);
}

/** Persist drillable mistakePuzzles for a game's blunders, deduped by position
 *  against the game's existing puzzles. Idempotent — re-running adds nothing new
 *  (position keys already seen). Skips blunders with no recorded best move. */
async function persistMistakePuzzlesForBlunders(
  gameId: string,
  blunders: BlunderForAnalysis[],
  /** REQUIRED: the game's provenance (source / opponent / date), so the
   *  rows carry the game's facts and never the builder's defaults. */
  from: MistakePuzzleProvenance,
  /** REQUIRED: the seat the student played (`recordSeat`). */
  studentSeat: 'white' | 'black',
): Promise<void> {
  // ONE PUZZLE PER POSITION PER GAME: a miss the coach stopped and the student
  // took back is filed live (`addTakenBackMistakePuzzle`); a retry at the same
  // board that also missed and stood is the same drill, not a second card.
  const existing = await db.mistakePuzzles.where('sourceGameId').equals(gameId).toArray();
  const seen = new Set(existing.map((p) => puzzlePositionKey(p.fen)));
  const fresh: MistakePuzzle[] = [];
  for (const b of blunders) {
    if (!b.bestSan) continue;
    const key = puzzlePositionKey(b.fen);
    if (seen.has(key)) continue;
    seen.add(key);
    const puzzle = buildMistakePuzzleFromCapture({
      fen: b.fen,
      studentSeat,
      playedSan: b.playedSan,
      bestSan: b.bestSan,
      cpLoss: b.cpLoss,
      gamePhase: b.gamePhase,
      moveNumber: b.moveNumber,
      from,
      evalBefore: b.evalBefore ?? null,
      allowedReplySan: b.pvAfterPlayed?.[0] ?? null,
      ...(b.pvAfterBest ? { bestLineSan: b.pvAfterBest } : {}),
    });
    if (puzzle) fresh.push(puzzle);
  }
  if (fresh.length > 0) await db.mistakePuzzles.bulkAdd(fresh);
}

/** One-time backfill: sweep the ALREADY-analyzed game library and fill the
 *  Thinking-Errors bucket from each game's annotations. The per-game bulk
 *  faucet only fires DURING analysis, so a library analyzed before the faucet
 *  existed never populated the tab — and re-analysis skips already-analyzed
 *  games. This catches those up (David 2026-06-11: "pulls from imported games
 *  that are analyzed?" — yes, but the existing library needed a backfill).
 *
 *  Cheap: reads stored annotations + the deterministic classifier (no LLM, no
 *  Stockfish). Idempotent per game (`hasMisconceptionsForGame`) AND gated by a
 *  meta flag so it runs once, not every boot. Yields to the event loop
 *  periodically so a big library doesn't jank the UI. Fire-and-forget. */
export async function backfillMisconceptionsFromAnalyzedGames(
  opts?: { force?: boolean },
): Promise<AutoAnalyzeResult> {
  // v2: re-sweep so already-tagged games also persist their POSITIONAL mistake
  // puzzles (the v1 sweep only logged the tally).
  const flagKey = 'misconceptions_backfill_v2';
  if (!opts?.force) {
    const done = await db.meta.get(flagKey);
    if (done?.value === 'true') return NO_RESULT;
  }

  const prefs = useAppStore.getState().activeProfile?.preferences;
  const chessComUsername = prefs?.chessComUsername;
  const lichessUsername = prefs?.lichessUsername;

  let classified = 0;
  let logged = 0;
  const games = await db.games.toArray();
  let processed = 0;
  for (const game of games) {
    if (!game.annotations || game.annotations.length === 0) continue;
    const username =
      game.source === 'chesscom' ? chessComUsername
      : game.source === 'lichess' ? lichessUsername
      : undefined;
    try {
      const r = await autoAnalyzeGameMisconceptions(game.id, username);
      classified += r.classified;
      logged += r.logged;
    } catch {
      /* continue — best-effort backfill */
    }
    // Yield every 20 games so the chess.js work doesn't block the UI thread.
    if (++processed % 20 === 0) await new Promise((res) => setTimeout(res, 0));
  }

  await db.meta.put({ key: flagKey, value: 'true' });
  void logAppAudit({
    kind: 'misconception-captured',
    category: 'subsystem',
    source: 'autoAnalyzeGame.backfillMisconceptionsFromAnalyzedGames',
    summary: `backfill swept ${games.length} games — classified=${classified} logged=${logged}`,
  });
  return { ...NO_RESULT, classified, logged };
}
