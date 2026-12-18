import { setUpPosed } from './setUpChance';
import { retryAfterSuspension } from './idbResilience';
import { noteAnalysis, lastSessionWasKilled } from './sessionWatch';
import { headerOf, scanGames, type GameHeader } from './gameScan';
import { applyVerdict, getVerdicts, saveVerdict, toVerdictLabel, verdictKey, verdictOutranks, VERDICT_TRUST_DEPTH } from './moveVerdictStore';
import { holdBackground, backgroundHolds, holdBackfills, waitWhileBoardHeld } from './foregroundActivity';
import { finishedBoardEval } from './finishedBoard';
import { Capacitor } from '@capacitor/core';
import { reviewBudget, deterministicAnalysisForAudit, DETERMINISTIC_FAN_NODES, DETERMINISTIC_FAN_WATCHDOG_MS } from './analysisDeterminism';
import { Chess } from 'chess.js';
import { db } from '../db/schema';
import { stockfishEngine, resolveWorkerUrl, isIosSafari } from './stockfishEngine';
import { earlierLine } from './earlierLine';
import { computeWeaknessProfile } from './weaknessAnalyzer';
import { generateMistakePuzzlesFromGame } from './mistakePuzzleService';
import { leadingBookPlies, warmBookLine } from './bookDeparture';
import { autoAnalyzeGameMisconceptions } from './autoAnalyzeGame';
import { detectBadHabitsFromGame } from './coachFeatureService';
import { classifyTacticsFromGame } from './tacticClassifierService';
import { useAppStore } from '../stores/appStore';
import { logAppAudit } from './appAuditor';
import { readCriticalMoment, type CriticalMomentRead } from './criticalMoment';
import { recordCapabilityEvidence } from './capabilityEvidence';
import { getHomeOpenings } from './homeOpeningService';
import { orderGamesForAnalysis } from './homeOpening';
import type { GameRecord, HeardVerdict, MoveAnnotation, MoveClassification, StockfishAnalysis, StoredOrderReads, StoredWeighReads, UserProfile } from '../types';
import { orderFollowUps, type OrderFollowUp } from './swappedOrder';
import { weighCandidateUcis, innerBoards } from './weighedMoves';
import { foldScore } from './humanReply';

// ─── Types ──────────────────────────────────────────────────────────────────

interface BatchAnalysisProgress {
  currentGame: number;
  totalGames: number;
  currentGameName: string;
  phase: 'analyzing' | 'computing_weaknesses' | 'done';
}

// ─── Constants ──────────────────────────────────────────────────────────────

// Per-move eval-curve depth. Raised 12→16 (David 2026-06-27) after a real
// game read 87% in-app vs 83.5% on chess.com: depth 12 missed the punishment
// of dubious moves, so cp-loss was under-counted and accuracy rounded HIGH.
// The accuracy FORMULA already matches chess.com's published model
// (accuracyService) — eval QUALITY (depth) was the gap. Bumping this stamps
// `analysisDepth` on each game; `gameNeedsAnalysis` re-analyzes anything below
// it, so existing depth-12 games refresh to the deeper number once.
export const ANALYSIS_DEPTH = 16;
/** Depth for the BEST MOVE on a slip — deliberately deeper than any eval depth
 *  and the ONE place the extra plies are load-bearing. This move becomes the
 *  SOLUTION to a mistake drill the student is graded against, so a shallow
 *  answer does not read as a slightly-off eval, it teaches the wrong move. Every
 *  other consumer wants a verdict, which is settled far shallower (see
 *  REVIEW_DEEP_DEPTH). Do not alias the two together again. */
export const BEST_MOVE_DEPTH = 18;
// BLUNDER_CP / MISTAKE_CP / INACCURACY_CP moved to `engineConstants` (imported
// below). They were duplicated in `moveRating` with DIFFERENT numbers, so the
// same Stockfish delta produced a different word in the review than in the
// coach's mouth. One home, one meaning.
/**
 * How many Stockfish engines to run in parallel for batch analysis.
 *
 * Each worker is a full WASM engine. On a desktop browser (8+ cores) running
 * 6 is smooth — which is why the web app never glitches. On a PHONE (Capacitor
 * WKWebView, 4-6 thermally-limited cores, less RAM) 6 concurrent engines
 * saturate the CPU and starve the main thread, so the whole app goes
 * glitchy / slow / frozen while analysis runs — and analysis runs right after
 * importing a big game library (David 2026-06-06: "the APP is frozen", web is
 * fine). Cap hard on native so the UI always keeps a couple of cores free.
 */
/** Cores assumed for a PHONE when the browser hides the count. iOS Safari and
 *  the Capacitor WKWebView do NOT expose `navigator.hardwareConcurrency`
 *  (fingerprinting policy), so it reads `undefined` on every iPhone. Every
 *  iPhone since the 6s has 6 cores (2 performance + 4 efficiency). */
const PHONE_ASSUMED_CORES = 6;
/** Hard cap on phone pool width. One asm.js engine per core, minus two cores
 *  kept free for the UI thread, voice playback and the coach's singleton
 *  engine. Memory is NOT the limit (~45MB per asm worker); a 5th engine
 *  time-slices with the others and thermally throttles ALL of them — the
 *  "hot phone" of the e1534fc era. (David 2026-09-05: "how many bots can we
 *  add?" — four.) */
const PHONE_POOL_CAP = 2;
// 🔒 TWO, AND ONE AT A TIME (2026-11-25, a new App Store user's web view was
// killed over and over within seconds of the batch pool spawning, and each
// reload auto-resumed the sweep and spawned it again). Each asm engine is its
// own JS context that cold-compiles 1.58MB of asm.js inside the WebContent
// process; four compiling at once is the memory spike iOS kills. Two engines,
// spawned one after the other on a phone, keep the peak at half.

/** A phone: the native app, or mobile-web iOS (Safari never reports native). */
function onPhone(): boolean {
  let isNative = false;
  try { isNative = Capacitor.isNativePlatform(); } catch { /* web */ }
  let isMobileWeb = false;
  try { isMobileWeb = isIosSafari(); } catch { /* partial mock without the export */ }
  return isNative || isMobileWeb;
}

function resolveWorkerPoolSize(): number {
  const reportedCores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency > 0
    ? navigator.hardwareConcurrency
    : undefined;
  let isNative = false;
  try { isNative = Capacitor.isNativePlatform(); } catch { /* web */ }
  // A PHONE is a phone whether it's the native app OR mobile-web Safari.
  // `isNativePlatform()` is FALSE in Safari, so mobile-web iOS was falling into
  // the desktop branch below and getting a pool of up to 6 asm.js engines —
  // each a heavy ~1.6MB module with its own WASM/asm heap. On an iPhone that
  // OOMs / thrashes, and the workers wedge and respawn without ever finishing a
  // game (David 2026-09-05, testing on iPhone Safari: `/weaknesses` spawned a
  // 3-worker asm pool that respawned with zero completions). `isIosSafari()`
  // catches the mobile-web iOS that `isNativePlatform()` misses.
  // try/catch, like Capacitor.isNativePlatform() above: WORKER_POOL_SIZE is a
  // top-level const, so this runs at module load. A partial test mock of
  // './stockfishEngine' that omits isIosSafari makes vitest THROW on the access
  // (its mock proxy rejects undefined exports rather than returning undefined),
  // which a `typeof` guard cannot prevent — the throw is on the binding access.
  // In real code the import is always present, so behavior is unchanged; a mock
  // without it simply reads as "not mobile web".
  let isMobileWeb = false;
  try { isMobileWeb = isIosSafari(); } catch { /* partial mock without the export */ }
  if (isNative || isMobileWeb) {
    // 🔒 PHONE (native iOS/Android + mobile-web iOS): a 4-worker asm.js pool.
    // Capped so the UI + voice always keep cores (a 6-core iPhone keeps 2 free).
    // Raised on David's call (2026-09-05, "still too slow") once the wedge was
    // proven to be the 8s spawn gate, NOT memory — heap sat at ~7% of cap on
    // the web test. Never more than PHONE_POOL_CAP.
    //
    // WHY THE POOL STAYS ON iOS — and why e1534fc's "no pool on iOS" was WRONG
    // (David 2026-09-05, "still stuck at 1"; confirmed in PostHog).
    //
    // e1534fc returned 0 here so iOS batch fell back to the native singleton,
    // reasoning the native ARM engine is "vastly faster" than the asm.js pool.
    // But it never verified the singleton COMPLETES a batch — and it does not.
    // The differential, straight off David's device (device eb8cc1c1):
    //
    //   WORKED (bundles 261efbd/b2c3f7f, misconception+weakness output flowing):
    //     gameAnalysisService.spawnDedicatedWorker  worker 0/1  variant=asm  (/weaknesses)
    //   BROKE (bundle 561d741d = e1534fc, ZERO analysis output all day):
    //     stockfishEngine.initialize  variant=ios-native   ← and NO pool workers
    //
    // With the pool gone, `analyzeGamePositions` runs every position of every
    // game through the native singleton in a tight sequential loop, and one
    // `analyzePosition` never resolves — the batch wedges on game 1 ("stuck at
    // 1"). The asm.js pool spawns isolated Worker engines and does not wedge; it
    // is the app's DELIBERATE safe iOS build (the WASM/multi builds are the ones
    // that crash-storm — see resolveWorkerUrl). e1534fc's real complaint — "2
    // asm engines grinding 831 games = hot phone" — is a BATCH-SIZE problem, and
    // it is fixed by ANALYSIS_PACKAGE_SIZE (games per tap), not by removing the
    // one engine path that actually finishes.
    //
    // 🔒 DO NOT SUBTRACT A RESERVE FROM A NUMBER THAT IS ALREADY ONE (David
    // 2026-09-05, "still seems slow" — and the device's own warm log said
    // `2/2 pool workers warm`, not 4/4).
    //
    // This read `Math.min(PHONE_POOL_CAP, cores - 2)` on the theory that iOS
    // HIDES `hardwareConcurrency`, so the fallback would supply 6 and the -2
    // reserve would leave 4. iOS does NOT hide it. David's iPhone REPORTS 4 —
    // and 4 is already a conservative figure Apple publishes for a 6-core part
    // (2 performance + 4 efficiency). Subtracting another 2 from the capped
    // number left a 2-worker pool: the exact width the change was meant to
    // double, shipped as a no-op and only visible in the warm-up audit line.
    //
    // min(cap, reported) puts 4 engines on 6 real cores, so the headroom the
    // subtraction was protecting still exists — it is Apple's reserve now
    // instead of a second one stacked on top of it.
    const cores = reportedCores ?? PHONE_ASSUMED_CORES;
    return Math.max(1, Math.min(PHONE_POOL_CAP, cores));
  }
  // Desktop web: keep it quick but don't hog every core.
  const cores = reportedCores ?? 4;
  return Math.max(2, Math.min(6, cores - 1));
}

const WORKER_POOL_SIZE = resolveWorkerPoolSize();

// Abort signal for background suspension (tab hidden → pause + auto-resume).
let _abortAnalysis = false;
// USER cancel — distinct from the suspension abort so the run does NOT
// auto-restart when the tab is visible (the finally block resumes only a
// suspension abort). Set by the "Stop analyzing" banner control.
let _userCancelled = false;

/** Stop the in-flight background game analysis at the next game boundary and do
 *  NOT auto-restart (the user asked to stop). The current game finishes; every
 *  game already analyzed keeps its insights (they're written per-game). */
export function cancelBackgroundAnalysis(): void {
  if (!_backgroundRunning) return;
  _userCancelled = true;
  _abortAnalysis = true;
  // Immediate UI feedback — hide the banner now; the loop unwinds shortly.
  useAppStore.getState().setBackgroundAnalysis(false, null);
}

// Review-priority pause (David 2026-07-19: opening a review sat on
// "Preparing your review…" forever behind a 707-game bulk analysis — the
// single user-blocking game must own the CPU). While paused, the batch
// loops finish their in-flight game, then idle between games; the flag
// clears in analyzeSingleGame's finally.
//
// 🔒 A HOLD IS COUNTED, AND IT LASTS AS LONG AS THE REVIEW IS OPEN (2026-10-13).
// It used to be one boolean set around `analyzeSingleGame` alone, so the moment
// that call returned the four batch workers came back while the walk, its
// projections and its critical-moment scan were still running on the same
// phone — two 12 s engine stalls and a review graded off starved reads
// (chesscom-1040709576). And two holders shared one flag, so the first to
// release freed the batch under the other. Each holder now takes its own
// release, and the batch also checks the hold before EVERY position, not only
// between games, so an in-flight game yields within one search.
/** Hold the batch sweep off the engine until the returned release is called.
 *  The ONE background hold (`foregroundActivity`): a review here and a Learn
 *  game there hold every background pass the same way. */
export const holdBatchAnalysis = holdBackground;

async function waitWhilePaused(): Promise<void> {
  while (backgroundHolds() > 0 && !_abortAnalysis) {
    await new Promise((r) => setTimeout(r, 500));
  }
}

// ─── Helpers ────────────────────────────────────────────────────────────────

// MATE_EVAL_THRESHOLD is now exported from engineConstants so all
// subsystems share the same value. Local alias kept for readability.
import {
  MATE_EVAL_THRESHOLD, mateEvalFor, storedMate, mateDistanceOf, SHORT_MATE_MOVES, MATE_HORIZON_CP, INACCURACY_CP, MISTAKE_CP, BLUNDER_CP,
  REVIEW_READ_DEPTH, REVIEW_REUSE_DEPTH,
} from './engineConstants';
import { capEval, winPctLost, bandForWinPctLost, winPercent, provesOnlyMove } from './accuracyService';
import type { PvEngine, MoveScorer, ScoredMove } from './pvPlayback';
import { moveScoresOneSearch, uciOfSan } from './moveCost';
import { detectBrilliancy, verifySacrificeDeep, SAC_VERIFY_DEPTH } from './brilliancy';
import { reviewPassFens } from './reviewMoveIntent';
import { lookupPositionEvals, storePositionEvals, prunePositionEvalCache, evalCacheKey, type EvalToStore } from './positionEvalCache';
import { profileForWrite } from './recordProfile';

/**
 * True when the engine's deep best-move (UCI) for `fenBefore` is the very move
 * that was actually played there. This happens because the slip is classified
 * from the SHALLOW eval pass (ANALYSIS_DEPTH) but the best move is found by a
 * DEEPER search (BEST_MOVE_DEPTH) — at the deeper depth the engine sometimes
 * confirms the played move WAS best, leaving us with a "mistake" whose best
 * move equals the move played. That bestMove is meaningless to every consumer
 * (the review narration would say "<played move> was stronger" and the mistake
 * puzzle's solution would be the move you played), so we drop it. David caught
 * this 2026-06-11 ("the opponent slipped but the better move it named was the
 * move the opponent played").
 */
/** Does the stored best move (UCI or SAN) denote the same move as `uci`? */
function bestMoveEqualsUci(fen: string, stored: string, uci: string): boolean {
  if (stored === uci) return true;
  try {
    const c = new Chess(fen);
    const m = c.move(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(stored) ? { from: stored.slice(0, 2), to: stored.slice(2, 4), promotion: stored[4] } : stored);
    return !!m && `${m.from}${m.to}${m.promotion ?? ''}` === uci;
  } catch { return false; }
}
/**
 * THE LINE AFTER THE BEST MOVE, KEPT (WO-MOTIFS-01 M3d). The sweep annotates
 * before the best move is refined, so it wrote `afterBest: []` — and the
 * refinement search that named the best move threw its line away: 0 of 415
 * stored lines on a real 950-game record carried one, so every tactic that
 * exists only as a line (a deflection, an x-ray, a pawn run) never reached the
 * game record. Kept only when the search's line STARTS with the stored best
 * move (the review path's own guard); the depth is the shallower line's.
 */
function keepBestLine(
  a: MoveAnnotation, fen: string, pv: readonly string[] | undefined, depth: number,
  /** The same search two depths shallower, from this board (its first move
   *  included) — the best line's free second read, or null. */
  earlier: readonly string[] | null,
): void {
  if (!a.bestMove || !pv || pv.length < 2 || !bestMoveEqualsUci(fen, a.bestMove, pv[0])) return;
  const d = Number.isFinite(depth) && depth > 0 ? depth : 0;
  a.pv = {
    ...a.pv,
    afterPlayed: a.pv?.afterPlayed ?? [], afterBest: pv.slice(1), depth: a.pv?.depth !== undefined ? Math.min(a.pv.depth, d) : d,
    ...(earlier?.length ? { earlierBest: [...earlier] } : {}),
  };
}
function bestMoveEqualsPlayed(
  fenBefore: string,
  playedSan: string,
  bestUci: string | null,
): boolean {
  if (!bestUci || bestUci.length < 4) return false;
  try {
    const probe = new Chess(fenBefore);
    const m = probe.move({
      from: bestUci.slice(0, 2),
      to: bestUci.slice(2, 4),
      promotion: bestUci.length > 4 ? bestUci[4] : undefined,
    });
    const strip = (s: string): string => s.replace(/[+#!?]+$/, '');
    return strip(m.san) === strip(playedSan);
  } catch {
    return false;
  }
}

// Exported so the offline narration harness (reviewFullGameNarration.harness
// .test.ts) classifies each ply with the SAME thresholds production uses —
// keeps the dial-in output faithful, never a re-implemented approximation.
const isFaultClass = (c: MoveClassification): boolean => c === 'inaccuracy' || c === 'mistake' || c === 'blunder';

export function classifyCpLoss(
  cpLoss: number,
  evalBefore?: number | null,
  evalAfter?: number | null,
  isPlayerWhiteMove?: boolean,
  deliveredMate?: boolean,
  fenBefore?: string | null,
  san?: string | null,
): MoveClassification {
  // 🔒 BRILLIANT (!!) FOLLOWS CHESS.COM (David 2026-09-09: "Make sure we follow
  // the same rules as chess.com for brilliant moves. I don't want our app to say
  // one thing and chess.com to say another"). chess.com's brilliant REQUIRES a
  // material sacrifice — a big eval gain or a found mate WITHOUT a sacrifice is
  // great/best, not brilliant. So every "brilliant" return below is gated on the
  // shared detector (sacrifice + best/near-best + stays-favourable + not-already-
  // winning); when it's a strong move but not a sacrifice, it downgrades to
  // 'great' — exactly chess.com's label. Needs the pre-move board (fenBefore+san)
  // to see the sacrifice; without them, never brilliant (the safe answer).
  const sign = isPlayerWhiteMove ? 1 : -1;
  const evalBeforeStudent = (evalBefore === undefined || evalBefore === null) ? null : evalBefore * sign;
  const evalAfterStudent = (evalAfter === undefined || evalAfter === null) ? null : evalAfter * sign;
  const postMateForStudent =
    (evalAfter !== undefined && evalAfter !== null && Math.abs(evalAfter) >= MATE_EVAL_THRESHOLD
      && (isPlayerWhiteMove ? evalAfter > 0 : evalAfter < 0)) || !!deliveredMate;
  const isBrilliant = (): boolean => {
    if (!fenBefore || !san) return false;
    return detectBrilliancy({
      isBest: false,                 // batch has no explicit best move; near-best is judged from cpLoss
      cpLossFromBestCp: cpLoss,      // student-POV eval given up vs best play (<= 0 for a gain)
      evalBeforeStudentCp: evalBeforeStudent,
      evalAfterStudentCp: evalAfterStudent,
      postForcedMateForStudent: postMateForStudent,
      fenBefore,
      san,
    }).brilliant;
  };

  // A move that DELIVERS checkmate is the best possible outcome — NEVER a
  // mistake, no matter what the post-mate eval reads. The engine returns 0 for
  // a terminal (checkmated) position, so the eval-swing math below would call
  // the mating move a "blunder" (evalBefore +winning → 0). Board-truth from the
  // SAN's '#' short-circuits that (audit 2026-07-20: "Rd8# was a blunder").
  if (deliveredMate) {
    const foundNewMate = evalBefore !== undefined && evalBefore !== null && Math.abs(evalBefore) < MATE_EVAL_THRESHOLD;
    if (!foundNewMate) return 'good';               // converting an already-decisive position
    return isBrilliant() ? 'brilliant' : 'great';   // found a mate: brilliant only if it's a sacrifice
  }
  // A MISSED FORCED MATE IS A BLUNDER, on every surface (David 2026-10-04:
  // "Keep it as a blunder in review"). Review graded 41.Qxe5+ — Qxd8# was on
  // the board — as GOOD because +7.8 is still winning in expected points;
  // Learn's `classifyMove` already called it a blunder. Same rule as
  // `mateContext`: the mover had a forced mate before and does not after.
  {
    const preMateForMover = evalBefore !== undefined && evalBefore !== null
      && Math.abs(evalBefore) >= MATE_EVAL_THRESHOLD && (isPlayerWhiteMove ? evalBefore > 0 : evalBefore < 0);
    const postMateForMover = evalAfter !== undefined && evalAfter !== null
      && Math.abs(evalAfter) >= MATE_EVAL_THRESHOLD && (isPlayerWhiteMove ? evalAfter > 0 : evalAfter < 0);
    // Only a SHORT mate given up is the blunder by itself — a search of any
    // depth sees it, so the read after the move showing none is the truth. A
    // longer mate can sit past that read's horizon (37.h3 kept a mate in 14
    // while Qb4+'s was 11); it is graded below, in expected points.
    const preDistance = mateDistanceOf(evalBefore);
    if (preMateForMover && !postMateForMover && preDistance !== null && preDistance <= SHORT_MATE_MOVES) return 'blunder';
    // …and a longer one given up is a slip only once the read after leaves the
    // decisive range: above it, the mate may simply sit past the horizon (the
    // walk's re-run graded 37.h3 an INACCURACY off the same +7.46).
    if (preMateForMover && !postMateForMover && evalAfterStudent !== null && evalAfterStudent >= MATE_HORIZON_CP) return 'good';
  }
  // Handle mate evals: the player's move leads to a forced mate.
  if (evalAfter !== undefined && evalAfter !== null && Math.abs(evalAfter) >= MATE_EVAL_THRESHOLD) {
    const goodForPlayer = isPlayerWhiteMove ? evalAfter > 0 : evalAfter < 0;
    // Keeping a mate that was already on the board turns nothing (G3): 24...Qf2+
    // inside a forced mate was graded GREAT (chesscom-1040709576). Finding the
    // mate where there was none is the turn.
    const mateWasThere = evalBefore !== undefined && evalBefore !== null
      && Math.abs(evalBefore) >= MATE_EVAL_THRESHOLD && (isPlayerWhiteMove ? evalBefore > 0 : evalBefore < 0);
    if (goodForPlayer) return isBrilliant() ? 'brilliant' : mateWasThere ? 'good' : 'great';
    // Walked into forced mate that wasn't there before
    if (evalBefore !== undefined && evalBefore !== null && Math.abs(evalBefore) < MATE_EVAL_THRESHOLD) {
      return 'blunder';
    }
    return 'good'; // Mate was already on the board
  }

  // ── GRADE IN EXPECTED POINTS, THE WAY CHESS.COM DOES ──────────────────────
  //
  // The accuracy percentage on this same screen was already built from win%
  // (sigmoid → exponential decay → harmonic mean, the published model). The
  // LABELS were raw centipawns, so the two halves of one review graded in
  // different currencies and the move counts could never line up with the
  // report David compares them against.
  //
  // chess.com bands on EXPECTED POINTS LOST — the same quantity — and says
  // plainly why: "the same centipawn loss can be a mistake in a tense position
  // and barely an inaccuracy in a decided one." Giving back 300cp at +9.0
  // barely moves the win probability; dropping 100cp at 0.00 moves it a lot.
  // Centipawns cannot express that, which is why this function used to need a
  // hand-rolled `STILL_WINNING_CP = 250` escape hatch to stop calling a winning
  // move a blunder. Grading in win% handles it natively, so that patch is gone
  // rather than reimplemented.
  //
  // When we have both evals, use them. Falling back to the centipawn bands only
  // when an eval is missing keeps a partial analysis labelled rather than blank.
  if (
    evalBefore !== undefined && evalBefore !== null
    && evalAfter !== undefined && evalAfter !== null
  ) {
    // Win% from the MOVER's side, so a drop is always "what this move gave up".
    // The band itself is computed in ONE place (accuracyService) so the drill
    // queue and this screen cannot drift apart on what "mistake" means.
    const lost = winPctLost(evalBefore, evalAfter, !!isPlayerWhiteMove);

    const band = bandForWinPctLost(lost);
    if (band) return band;
    // Not a fault. BRILLIANT (G2) is a sound sacrifice that is best or nearly
    // best, from a position not already won — judged on EVERY such move. It
    // used to be checked only when the eval ROSE, and a rise is search noise
    // (the position before the move already holds the opponent's error), so a
    // real sacrifice that simply held the eval could never be brilliant.
    if (isBrilliant()) return 'brilliant';
    // GREAT (G3) is the only good move or one that turns the game. That needs
    // the runner-up's eval, which this function does not have, so the review
    // grader decides it (`onlyMoveGapCp`). A rise alone is never Great: a plain
    // recapture was graded GREAT on noise (chesscom-1040709576, 4...cxd4).
    return 'good';
  }

  // No eval pair — fall back to the centipawn bands.
  if (cpLoss >= BLUNDER_CP) return 'blunder';
  if (cpLoss >= MISTAKE_CP) return 'mistake';
  if (cpLoss >= INACCURACY_CP) return 'inaccuracy';
  if (isBrilliant()) return 'brilliant';
  return 'good';
}

export function replayPgnToFens(pgn: string): { fens: string[]; moves: string[] } {
  const chess = new Chess();
  const fens: string[] = [];
  const moves: string[] = [];
  try {
    chess.loadPgn(pgn);
    // Read positions straight from the VERBOSE history — `.before` on the first
    // ply is the game's TRUE starting FEN (honors a `[SetUp]`/`[FEN]` header:
    // odds games, custom positions) and `.after` is the FEN after each ply. The
    // old code did `chess.reset()` (back to the STANDARD board) and re-`move`d
    // the SANs — which threw/truncated on a later move that's legal only on the
    // custom board (the two-knights-odds game where 3.O-O is legal without the
    // g1-knight but illegal on a standard board). No replay, no throw.
    const verbose = chess.history({ verbose: true });
    if (verbose.length > 0) {
      fens.push(verbose[0].before);
      for (const mv of verbose) { fens.push(mv.after); moves.push(mv.san); }
    } else {
      fens.push(chess.fen());
    }
  } catch {
    // Return what we have
    if (fens.length === 0) fens.push(new Chess().fen());
  }
  return { fens, moves };
}

// ─── Dedicated Worker ───────────────────────────────────────────────────────

/**
 * A dedicated Stockfish Web Worker that processes positions sequentially.
 * Each worker owns one game at a time — multiple workers run games in parallel.
 */
/** Every DedicatedWorker alive right now — warm OR leased (the dive, the
 *  critical-moment fan, batch analysis). `releasePool` only ever sees the warm
 *  ones, so until this set existed nothing could name, let alone tear down, a
 *  worker a caller was still holding. `destroyAllAnalysisWorkers` reads it on
 *  `pagehide` (engineLifecycle) so the next document boots against freed WASM
 *  memory — the #21 storm was the multi engine failing to allocate its shared
 *  heap while the previous document's engines were still resident. */
const _liveWorkers = new Set<DedicatedWorker>();

class DedicatedWorker {
  private worker: Worker;
  /** Set by `destroy()`. A dead worker must never re-enter the warm pool —
   *  a lease released AFTER a `pagehide` teardown would otherwise resurrect
   *  terminated workers as "warm", and the next `warmAnalysisPool()` would
   *  spawn nothing and hand out corpses (#21, caught by the unload test). */
  dead = false;
  /** The searches in flight, each able to fail at once. */
  private inFlight = new Set<(err: Error) => void>();

  constructor(worker: Worker) {
    this.worker = worker;
    _liveWorkers.add(this);
    // A WORKER THAT CRASHES IS DEAD AT ONCE (hand walk 2026-12-17, B2: a pool
    // worker threw `RuntimeError: unreachable` and the review's grading never
    // finished). The crash posts no `bestmove`, so every search on it — the one
    // in flight and each one after — used to wait out its full timeout (34 s a
    // read, several reads a move), and the grade crawled for hours. Now the
    // crash fails them all at once; the grader re-reads on a live worker and
    // names what it could not read (`review-reads-depth`).
    // (`onerror`, replacing the spawn's: that one only guarded the load.)
    worker.onerror = () => { this.crashed(); };
  }

  /** The worker threw: it is dead, its searches fail now. */
  crashed(): void {
    if (this.dead) return;
    void logAppAudit({
      kind: 'stockfish-error',
      category: 'subsystem',
      source: 'gameAnalysisService.DedicatedWorker.crashed',
      summary: `pool worker crashed; ${this.inFlight.size} search(es) in flight failed at once`,
    });
    this.destroy();
  }

  /** Track one search; returns its untrack. */
  private track(fail: (err: Error) => void): () => void {
    this.inFlight.add(fail);
    return () => { this.inFlight.delete(fail); };
  }

  /** ONE SEARCH AT A TIME PER WORKER (review of chesscom-1040709576,
   *  2026-10-13). Every search listens on the worker's single message stream,
   *  so two searches in flight on one worker read the same `info`/`bestmove`
   *  lines: the sacrifice ledger ran its take and decline searches with
   *  `Promise.all` and both came back with the same move ("if they take with
   *  Nxe4 or decline with Nxe4"). Searches queue here; no caller can
   *  interleave them. */
  private searchChain: Promise<unknown> = Promise.resolve();
  private serial<T>(run: () => Promise<T>): Promise<T> {
    const next = this.searchChain.then(run, run);
    this.searchChain = next.catch(() => undefined);
    return next;
  }

  analyzePosition(
    fen: string,
    depth: number,
    budgetMs?: number,
    /** How many plies of the line to keep. The record keeps eight; a cost
     *  reason's deep read keeps the whole line (`analyzeDeep`). */
    pvPlies = 8,
  ): Promise<{ evaluation: number; bestMove: string; depth: number; pv: string[]; earlier?: { depth: number; moves: string[] } | null }> {
    // A finished board is exact at any depth — never searched (`finishedBoard`).
    const done = finishedBoardEval(fen);
    if (done !== null) return Promise.resolve({ evaluation: done, bestMove: '(none)', depth, pv: [] });
    return this.serial(() => (this.dead ? Promise.reject(new Error('Worker is dead')) : this.analyzePositionNow(fen, depth, budgetMs, pvPlies)));
  }

  analyzeFan(
    fen: string,
    lines: number,
    depth: number,
    budgetMs: number,
    searchmoves: readonly string[] | null,
  ): Promise<Array<{ rank: number; evaluation: number; mate: number | null; bound: 'lower' | 'upper' | null; moves: string[]; depth?: number }>> {
    if (finishedBoardEval(fen) !== null) return Promise.resolve([]);
    return this.serial(() => (this.dead ? Promise.reject(new Error('Worker is dead')) : this.analyzeFanNow(fen, lines, depth, budgetMs, searchmoves)));
  }

  /** Signal a genuinely new game — sends `ucinewgame` ONCE so the hash is
   *  cleared between games, never between positions of the same game. */
  newGame(): void {
    try { this.worker.postMessage('ucinewgame'); } catch { /* dead worker; analyzePosition will report it */ }
  }

  /** @param budgetMs optional `movetime` cap. REQUIRED on a slow engine: this
   *  used to send a bare `go depth 16` against a hard 10s reject, so on the
   *  asm.js build (every iPhone) a deep search simply blew the timeout and the
   *  caller lost the position. With a budget the search returns whatever depth
   *  it reached in time — and reports it, so the caller can record what it
   *  actually got instead of what it asked for. */
  private analyzePositionNow(
    fen: string,
    depth: number,
    budgetMs?: number,
    pvPlies = 8,
  ): Promise<{ evaluation: number; bestMove: string; depth: number; pv: string[]; earlier?: { depth: number; moves: string[] } | null }> {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        untrack();
        this.worker.removeEventListener('message', handler);
        reject(new Error('Analysis timed out'));
      }, budgetMs ? budgetMs + 4_000 : 10_000);
      const untrack = this.track((err) => {
        clearTimeout(timeoutId);
        this.worker.removeEventListener('message', handler);
        reject(err);
      });

      const blackToMove = fen.split(' ')[1] === 'b';
      let lastEval = 0;
      let sawExact = false;
      let lastDepth = 0;
      let lastPv: string[] = [];
      // The exact line at each depth — the free second read (`earlierLine`).
      const byDepth = new Map<number, string[]>();

      const handler = (event: MessageEvent<string>): void => {
        const data = event.data;
        // The worker can post a non-string message (Emscripten glue frames, and
        // error/status objects from a crashing multi-thread bundle). A bare
        // data.startsWith then throws an uncaught "t.startsWith is not a
        // function" pageerror (caught live in the 2026-07-25 hand audit). Ignore
        // anything that isn't a UCI text line.
        if (typeof data !== 'string') return;

        if (data.startsWith('info ')) {
          const depthMatch = /\bdepth (\d+)/.exec(data);
          if (depthMatch) lastDepth = Number(depthMatch[1]) || lastDepth;
          const scoreMatch = /score (cp|mate) (-?\d+)/.exec(data);
          // A bounded score is not a verdict; keep the last exact one.
          const bounded = /\b(?:lowerbound|upperbound)\b/.test(data);
          if (scoreMatch && !(bounded && sawExact)) {
            if (!bounded) sawExact = true;
            const scoreType = scoreMatch[1];
            const scoreValue = parseInt(scoreMatch[2]);
            lastEval = scoreType === 'mate'
              ? mateEvalFor(scoreValue)
              : scoreValue;
          }
          const pvMatch = / pv (.+)$/.exec(data);
          // The line belongs to its score: a bound kept out above keeps its pv out too.
          if (pvMatch && !(bounded && sawExact && scoreMatch)) lastPv = pvMatch[1].trim().split(/\s+/).slice(0, pvPlies);
          if (pvMatch && depthMatch && scoreMatch && !bounded) byDepth.set(Number(depthMatch[1]), pvMatch[1].trim().split(/\s+/).slice(0, pvPlies));
        }

        const bmMatch = /^bestmove (\S+)/.exec(data);
        if (bmMatch) {
          clearTimeout(timeoutId);
          untrack();
          this.worker.removeEventListener('message', handler);
          const flip = blackToMove ? -1 : 1;
          resolve({ evaluation: lastEval * flip, bestMove: bmMatch[1], depth: lastDepth, pv: lastPv, earlier: earlierLine(byDepth, lastDepth) });
        }
      };

      try {
        this.worker.addEventListener('message', handler);
        // NO `ucinewgame` per position (the singleton learned this on
        // 2026-07-03; the pool had not). On the multi-thread build every
        // `ucinewgame` clears the hash with a fresh std::thread per search
        // thread — a new pthread Worker each when the runtime's idle pool is
        // empty — and the census on 2026-09-07 found 101 such workers behind
        // three engines. One `ucinewgame` per GAME (`newGame()`), never per ply.
        //
        // THE ONE EXCEPTION IS THE AUDIT DETERMINISM SWITCH (PLAN #70). This
        // pool runs the SINGLE-thread build (`resolveWorkerUrl({ singleThread:
        // true })`), so a per-position clear is a 16 MB memset and spawns
        // nothing — and it is what makes a pool search a pure function of
        // (fen, depth). Without it the work queue decides which worker's WARM
        // hash searches a position, and that assignment is timing: on the same
        // bundle at the same depth, ply 50 graded a 1.1 mistake in one run and
        // a 0.7 inaccuracy in the next. Product code never sets the flag.
        if (deterministicAnalysisForAudit()) this.worker.postMessage('ucinewgame');
        this.worker.postMessage(`position fen ${fen}`);
        this.worker.postMessage(budgetMs ? `go depth ${depth} movetime ${budgetMs}` : `go depth ${depth}`);
      } catch {
        clearTimeout(timeoutId);
        untrack();
        this.worker.removeEventListener('message', handler);
        reject(new Error('Worker is dead'));
      }
    });
  }

  /**
   * THE MULTIPV FAN — how many moves still hold, not just which is best.
   *
   * The pool pins `MultiPV 1` at spawn because every consumer until now wanted
   * one line. The critical-moment read needs THREE, and it needs them on the
   * plies the classifier did NOT flag — a student who found the only move has a
   * swing of zero, so nothing in the stored `MoveAnnotation` can reach it. The
   * option is set immediately before the search and restored immediately after
   * `bestmove`, so a released worker is byte-for-byte what the next consumer
   * expects.
   *
   * Per rank it keeps the DEEPEST info line, preferring an exact score over a
   * bounded one at the same depth: a bound is the search saying "I cut off
   * before proving this", and a count built on one is a count that can be wrong
   * in either direction. The bound travels on the line so the reader decides.
   */
  private analyzeFanNow(
    fen: string,
    lines: number,
    depth: number,
    budgetMs: number,
    /** Restrict the search to these moves (UCI), or null for all of them. */
    searchmoves: readonly string[] | null,
  ): Promise<Array<{ rank: number; evaluation: number; mate: number | null; bound: 'lower' | 'upper' | null; moves: string[] }>> {
    return new Promise((resolve, reject) => {
      const deterministic = deterministicAnalysisForAudit();
      const timeoutId = setTimeout(() => {
        cleanup();
        reject(new Error('Fan analysis timed out'));
      }, deterministic ? DETERMINISTIC_FAN_WATCHDOG_MS : budgetMs + 4_000);

      const blackToMove = fen.split(' ')[1] === 'b';
      const flip = blackToMove ? -1 : 1;
      const best = new Map<number, { depth: number; cp: number; mate: number | null; bound: 'lower' | 'upper' | null; pv: string[] }>();

      const untrack = this.track((err) => { cleanup(); reject(err); });
      const cleanup = (): void => {
        clearTimeout(timeoutId);
        untrack();
        this.worker.removeEventListener('message', handler);
        // RESTORE THE POOL'S CONTRACT. Every other consumer of a warm worker
        // assumes MultiPV 1; leaving it at 3 would silently change their reads.
        try { this.worker.postMessage('setoption name MultiPV value 1'); } catch { /* dead worker */ }
      };

      const handler = (event: MessageEvent<string>): void => {
        const data = event.data;
        if (typeof data !== 'string') return;
        if (data.startsWith('info ')) {
          const mv = /\bmultipv (\d+)/.exec(data);
          const d = /\bdepth (\d+)/.exec(data);
          const sc = /\bscore (cp|mate) (-?\d+)/.exec(data);
          if (!mv || !d || !sc) return;
          const rank = Number(mv[1]);
          const seen = Number(d[1]);
          const bd = /\b(lowerbound|upperbound)\b/.exec(data);
          const bound: 'lower' | 'upper' | null = bd ? (bd[1] === 'lowerbound' ? 'lower' : 'upper') : null;
          const prev = best.get(rank);
          // Deeper wins, EXCEPT a bound never replaces an exact score — a
          // search stopped on an aspiration fail-high leaves "mate 9
          // lowerbound" as its last word, and that is not a proven mate
          // (Learn walk 2026-10-02, …Rg2). At equal depth an exact score
          // replaces a bound.
          if (prev && bound !== null && prev.bound === null) return;
          if (prev && !(seen > prev.depth || (seen === prev.depth && prev.bound !== null && bound === null))) return;
          const pvm = / pv (.+)$/.exec(data);
          best.set(rank, {
            depth: seen,
            cp: sc[1] === 'cp' ? Number(sc[2]) : 0,
            mate: sc[1] === 'mate' ? Number(sc[2]) : null,
            bound,
            pv: pvm ? pvm[1].trim().split(/\s+/).slice(0, 8) : [],
          });
        }
        if (/^bestmove /.test(data)) {
          cleanup();
          resolve([...best.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([rank, v]) => ({
              rank,
              // White-POV, matching `AnalysisLine` everywhere else in the app.
              evaluation: v.cp * flip,
              mate: v.mate == null ? null : v.mate * flip,
              bound: v.bound,
              moves: v.pv,
              depth: v.depth,
            })));
        }
      };

      try {
        this.worker.addEventListener('message', handler);
        this.worker.postMessage(`setoption name MultiPV value ${Math.max(2, lines)}`);
        // Same audit-only cold start as `analyzePosition` (PLAN #70): the fan
        // decides the critical moment, and a pinned pair read "10 speak" vs
        // "9 speak" on one bundle because the fan's read is time-boxed on a
        // warm, queue-assigned table. Under the flag the CLOCK goes too — a
        // node limit is the bound that is both deterministic and finite (see
        // DETERMINISTIC_FAN_NODES for the measurement that ruled out lifting
        // the clock). Product code never sets the flag.
        if (deterministic) this.worker.postMessage('ucinewgame');
        this.worker.postMessage(`position fen ${fen}`);
        const only = searchmoves && searchmoves.length > 0 ? ` searchmoves ${searchmoves.join(' ')}` : '';
        this.worker.postMessage(deterministic
          ? `go depth ${depth} nodes ${DETERMINISTIC_FAN_NODES}${only}`
          : `go depth ${depth} movetime ${budgetMs}${only}`);
      } catch {
        cleanup();
        reject(new Error('Worker is dead'));
      }
    });
  }

  /** Liveness probe for a WARM worker: `isready` → `readyok` within `timeoutMs`.
   *  A worker iOS killed while the app sat in the background never answers. */
  ping(timeoutMs: number): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      const handler = (event: MessageEvent<unknown>): void => {
        if (event.data === 'readyok') finish(true);
      };
      const finish = (ok: boolean): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.worker.removeEventListener('message', handler);
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      try {
        this.worker.addEventListener('message', handler);
        this.worker.postMessage('isready');
      } catch {
        finish(false);
      }
    });
  }

  destroy(): void {
    this.dead = true;
    for (const fail of [...this.inFlight]) fail(new Error('Worker is dead'));
    this.inFlight.clear();
    try {
      this.worker.postMessage('stop');
    } catch {
      // Worker already terminated (e.g. iOS killed it while backgrounded)
    }
    try {
      this.worker.terminate();
    } catch {
      // Already dead
    }
    _liveWorkers.delete(this);
  }
}

/**
 * Spawn a dedicated Stockfish worker, wait for it to be ready.
 */
/** How long to wait for a POOL worker before giving up on the pool.
 *
 *  🔒 NOT the engine's 45s init budget. The pool is an OPTIMISATION — if its workers
 *  can't boot we fall back to the singleton and the review still runs. Waiting
 *  45s to learn that is 45 seconds of a blank progress bar added to the front of
 *  every review on any platform where the pool can't spawn, which until the fix
 *  below was every iPhone. A worker that hasn't said `readyok` in 8s is not
 *  coming; take the fallback and start analysing. */
const POOL_SPAWN_TIMEOUT_MS = 8_000;

/** Spawn wait for the asm.js build SPECIFICALLY — the engine's full init budget.
 *
 *  🚨 THE REGRESSION THAT BROKE BATCH ANALYSIS ON EVERY iPHONE (David 2026-09-05,
 *  "still spinning on 1/50"; "≤30s a game before it broke"). The 8s wait above
 *  is right for the fast WASM builds, but the asm.js bundle the pool spawns on
 *  iOS must cold-compile 1.58MB before it can say `readyok` — up to ~45s on a
 *  phone (stockfishEngine.INIT_TIMEOUT_MS exists for exactly this). So under an
 *  8s gate the asm pool NEVER became ready: every spawn timed out, the pool
 *  "failed", and the sweep fell back to the sequential singleton — which on
 *  native is `ios-native` (wedges on a batch) and on web is asm at the 5s review
 *  budget (~3 min/game). Both read as "stuck at 1." The fallback was only a
 *  console.warn, so the audit stream showed nothing but silent workers.
 *
 *  Before the Sep-2 rewrite the pool waited long enough for asm to compile, the
 *  workers came up, and the sweep ran in parallel at ≤30s/game. Waiting for asm
 *  is the fix because the fallback is strictly worse than the wait. */
const ASM_POOL_SPAWN_TIMEOUT_MS = 45_000;

function spawnDedicatedWorker(index: number): Promise<DedicatedWorker> {
  return new Promise((resolve, reject) => {
    // Armed AFTER the build is resolved (below) so the wait can be variant-aware.
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    try {
      // 🔒 ASK THE ENGINE WHICH BUILD RUNS HERE — DO NOT HARDCODE ONE.
      //
      // This said `/stockfish/stockfish-18-lite-single.js` outright: the WASM
      // single build. `stockfishEngine.resolveWorkerUrl` routes iOS AWAY from
      // that exact file because it `call_indirect`-traps on WebKit — that is
      // why the asm.js build exists at all.
      //
      // So on every iPhone the pool spawned workers that could never signal
      // ready, waited out the timeout, logged "Worker pool failed, falling back
      // to single engine", and analysed the whole game SEQUENTIALLY on the
      // slowest engine we ship. That is the 216-second review David reported:
      // 66 positions × ~3.3s, one at a time, after a dead wait for a pool that
      // never had a chance.
      //
      // One owner for "which engine build runs on this device". The pool is a
      // second consumer of that decision, not a place to re-guess it.
      // One search per pool worker → the single-thread build (no pthread
      // workers under an idle engine; see resolveWorkerUrl's singleThread).
      const resolved = resolveWorkerUrl({ singleThread: true });
      // asm.js cold-compiles ~1.58MB before `readyok` — give it the engine's
      // full init budget. Fast WASM builds keep the short gate.
      const spawnTimeoutMs = resolved.variant === 'asm' ? ASM_POOL_SPAWN_TIMEOUT_MS : POOL_SPAWN_TIMEOUT_MS;
      // A spawn that times out (or errors) must TERMINATE its Worker, not just
      // reject: the engine keeps compiling and allocating in the background,
      // the pool spawns a replacement, and every retry leaks another resident
      // Stockfish. On a loaded box that compounded to a 12 GB renderer while
      // the JS heap sat at 230 MB (prod audit 2026-09-06).
      let worker: Worker | null = null;
      timeoutId = setTimeout(() => {
        try { worker?.terminate(); } catch { /* already gone */ }
        reject(new Error(`Worker ${index} init timed out after ${spawnTimeoutMs}ms (variant=${resolved.variant})`));
      }, spawnTimeoutMs);
      // NAME THE BUILD THE POOL SPAWNS. The pool is the only Stockfish consumer
      // that spawned workers WITHOUT recording which build it chose, so when
      // `stockfish-18-lite-single.js` crash-stormed a device on 2026-09-02 (276
      // WASM traps in 4 minutes) there was no variant event to attribute it to —
      // every `stockfish_variant` in the window said `ios-native` from the
      // singleton, and the crashing loader was invisible. One log per pool
      // worker makes the next occurrence self-identifying.
      void logAppAudit({
        kind: 'stockfish-variant-resolved',
        category: 'subsystem',
        source: 'gameAnalysisService.spawnDedicatedWorker',
        summary: `pool worker ${index} variant=${resolved.variant} url=${resolved.url} reason=${resolved.reason}`,
      });
      worker = new Worker(resolved.url, resolved.workerType === 'module' ? { type: 'module' } : undefined);
      const w = worker;

      w.onerror = () => {
        clearTimeout(timeoutId);
        try { w.terminate(); } catch { /* already gone */ }
        reject(new Error(`Worker ${index} failed to load`));
      };

      const readyHandler = (event: MessageEvent<string>): void => {
        if (event.data === 'readyok') {
          clearTimeout(timeoutId);
          w.removeEventListener('message', readyHandler);
          w.postMessage('setoption name MultiPV value 1');
          resolve(new DedicatedWorker(w));
        }
      };

      w.addEventListener('message', readyHandler);
      w.postMessage('uci');
      w.postMessage('isready');
    } catch {
      clearTimeout(timeoutId);
      reject(new Error(`Worker ${index} spawn failed`));
    }
  });
}

// ─── Warm pool ──────────────────────────────────────────────────────────────
//
// 🔒 THE POOL IS WARMED AT LAUNCH AND KEPT ALIVE BETWEEN RUNS (David 2026-09-05:
// "get those parallel computers warming up at app launch"). The asm.js build a
// phone runs cold-compiles ~1.58MB PER WORKER (~45s) — and every sweep and every
// review used to pay that from cold, then TERMINATE the workers at the end so
// the next tap paid it again. Now App.tsx warms the pool a few seconds after
// boot (when the library has games), and every consumer ACQUIRES from the warm
// set and RELEASES back to it. A worker only dies when it wedges or fails a
// liveness ping.
//
// Memory is not the cost that matters: ~45MB per resident asm worker, against a
// 45s blank progress bar in front of every Analyze tap.

/** How long a warm worker gets to answer `isready` before it is presumed dead. */
const WARM_PING_TIMEOUT_MS = 1_500;
let _warmPool: DedicatedWorker[] = [];
let _warmPromise: Promise<void> | null = null;

function resolvedVariantName(): string {
  try { return resolveWorkerUrl().variant; } catch { return 'unknown'; }
}

/**
 * THE LAUNCH WARM-UP — desktop only (David's phone, 2026-10-18: "Phone hot app
 * slow"). On a phone the pool is four asm.js engines at ~45s of full CPU each to
 * compile, and the launch gate ("some game still needs analysis") is always true
 * for a real library — so every launch spent minutes of four engines on work
 * nobody asked for while the student played in Learn. The pool still spawns on
 * demand the moment a run needs it; a phone pays the compile then, once.
 */
export async function warmAnalysisPoolAtLaunch(): Promise<number> {
  if (onPhone()) return 0;
  return (await countGamesNeedingAnalysis()) > 0 ? warmAnalysisPool() : 0;
}

/**
 * Spawn the full pool ahead of any demand and park it warm. Idempotent and
 * single-flight; a spawn failure leaves whatever came up. Returns the warm
 * count. Safe to call anywhere — a no-op where `Worker` does not exist.
 */
/** Spawn `count` pool workers, numbered from `first`. On a phone they come up
 *  ONE AFTER ANOTHER, so only one asm.js compile is ever in flight (the
 *  WebContent memory spike iOS kills); elsewhere in parallel. A failed spawn
 *  is skipped, as before. */
export async function spawnWorkers<W = DedicatedWorker>(
  count: number,
  first: number,
  phone: boolean = onPhone(),
  spawn: (index: number) => Promise<W> = spawnDedicatedWorker as unknown as (index: number) => Promise<W>,
): Promise<W[]> {
  const out: W[] = [];
  if (phone) {
    for (let i = 0; i < count; i++) {
      try { out.push(await spawn(first + i)); } catch { /* skipped, as the parallel path does */ }
      noteAnalysis(first + out.length, true);
    }
    return out;
  }
  const results = await Promise.allSettled(Array.from({ length: count }, (_, i) => spawn(first + i)));
  for (const r of results) if (r.status === 'fulfilled') out.push(r.value);
  noteAnalysis(first + out.length, true);
  return out;
}

export async function warmAnalysisPool(): Promise<number> {
  if (typeof Worker === 'undefined') return 0;
  if (_warmPool.length > 0) return _warmPool.length;
  if (_warmPromise) { await _warmPromise; return _warmPool.length; }
  const started = Date.now();
  const run = (async (): Promise<void> => {
    const spawned = await spawnWorkers(WORKER_POOL_SIZE, 0);
    _warmPool.push(...spawned);
    void logAppAudit({
      kind: 'analysis-pool-warmed',
      category: 'subsystem',
      source: 'gameAnalysisService.warmAnalysisPool',
      summary: `${spawned.length}/${WORKER_POOL_SIZE} pool workers warm (variant=${resolvedVariantName()}) in ${Date.now() - started}ms`,
    });
  })();
  _warmPromise = run;
  try { await run; } finally { _warmPromise = null; }
  return _warmPool.length;
}

/**
 * Take up to `size` LIVE workers: warm ones first (liveness-pinged; a dead one is
 * dropped), then fresh spawns for any shortfall. Throws only when NO worker at
 * all could be had — callers then take the singleton fallback exactly as before.
 */
async function acquirePool(size: number): Promise<DedicatedWorker[]> {
  cancelIdleRetire(); // in active use again — don't let the retire timer fire
  if (_warmPromise) { try { await _warmPromise; } catch { /* spawn below */ } }
  const taken = _warmPool.splice(0, size);
  const alive: DedicatedWorker[] = [];
  if (taken.length > 0) {
    const pings = await Promise.all(taken.map((w) => w.ping(WARM_PING_TIMEOUT_MS)));
    taken.forEach((w, i) => { if (pings[i]) alive.push(w); else w.destroy(); });
  }
  const shortfall = size - alive.length;
  if (shortfall > 0) {
    for (const r of await spawnWorkers(shortfall, alive.length)) alive.push(r);
    if (alive.length === 0) throw new Error('no analysis pool worker could be spawned');
  }
  return alive;
}

// How long the warm pool may sit idle before it's retired. Analysis is bursty
// (review a game, then nothing for minutes), and holding WORKER_POOL_SIZE resident
// WASM heaps for the whole session is a standing RAM/CPU cost the user feels as
// "something maxing out memory" (perf fix 2026-09-08). Keep the pool warm ACROSS a
// review/sweep, but destroy it once genuinely idle; the next run re-warms on demand.
const POOL_IDLE_RETIRE_MS = 60_000;
let _idleRetireTimer: ReturnType<typeof setTimeout> | null = null;

function cancelIdleRetire(): void {
  if (_idleRetireTimer) { clearTimeout(_idleRetireTimer); _idleRetireTimer = null; }
}

function scheduleIdleRetire(): void {
  cancelIdleRetire();
  if (typeof setTimeout === 'undefined') return;
  _idleRetireTimer = setTimeout(() => {
    _idleRetireTimer = null;
    // Only retire if nothing was acquired since (acquirePool cancels this timer).
    for (const w of _warmPool) w.destroy();
    _warmPool = [];
    noteAnalysis(0, false);
  }, POOL_IDLE_RETIRE_MS);
  // Don't keep the process alive for this in Node/test contexts.
  (_idleRetireTimer as { unref?: () => void }).unref?.();
}

/**
 * A POOL-BACKED `PvEngine` set for the review's projection passes (CLAUDE.md
 * G4.6, David 2026-09-16: "we need to fix that seven second lag").
 *
 * The lag was never the per-call deadline. One projected line is ~7 engine
 * calls (a root read plus one per playout ply), `stockfishEngine` is a
 * singleton whose queue deliberately SERIALIZES every request so they don't
 * cancel each other, and the number of lines is now unbounded (G4.5) — so a
 * game with a dozen flagged moves became ~84 sequential depth-14 analyses, and
 * the deadline was hiding it by aborting slow ones. Aborting a line is a hard
 * cap on teaching wearing a latency costume.
 *
 * `computePvLine` already takes an `engine`, so the seam exists: hand it one
 * engine per pool worker and the caller can run N lines concurrently, costing
 * about the slowest instead of the sum.
 *
 * Shape note: a pool worker reports `{evaluation, bestMove, depth, pv}` with no
 * MultiPV fan, while `computePvLine` reads `evaluation` and `topLines`. A
 * rank-1 line synthesised from `bestMove` + `pv` is exactly what it consumes
 * (`topLines[0].moves`), so nothing is lost on this path. Do NOT reach for
 * these engines where a real MultiPV fan is needed (decision-leverage /
 * `moverGap12` read the rank-2 line) — those belong on the singleton.
 *
 * Returns null when no worker can be had; the caller then uses the singleton
 * exactly as before, so this can only ever make the review faster, never
 * quieter.
 */
interface PooledPvEngines {
  engines: Array<PvEngine & MoveScorer & BestOfEngine & DeepReadEngine>;
  release: () => void;
}

/** An engine that can return the single best of a restricted set of moves. */
export interface BestOfEngine {
  bestOf(fen: string, ucis: readonly string[], depth: number): Promise<ScoredMove | null>;
}

/** A pooled engine's deep read: the whole principal line and the same search
 *  two depths shallower (`AnalysisLine.earlier`). */
export interface DeepReadEngine {
  /** `budgetMs`: this read's own time budget (the pool's otherwise). */
  analyzeDeep(fen: string, depth: number, budgetMs?: number): Promise<StockfishAnalysis>;
}

/** Plies of line a deep read keeps — a cost that lands ten moves on fits. */
const DEEP_READ_PV_PLIES = 30;

export async function acquirePvEngines(
  size: number,
  budgetMs = 6_000,
): Promise<PooledPvEngines | null> {
  let workers: DedicatedWorker[];
  try {
    workers = await acquirePool(Math.max(1, Math.min(size, WORKER_POOL_SIZE)));
  } catch {
    return null; // no worker at all — caller falls back to the singleton
  }
  if (workers.length === 0) return null;
  const engines: Array<PvEngine & MoveScorer & BestOfEngine & DeepReadEngine> = workers.map((w) => ({
    /** The best of exactly these moves — one line, one search (searchmoves). */
    async bestOf(fen: string, ucis: readonly string[], depth: number): Promise<ScoredMove | null> {
      const fan = await w.analyzeFan(fen, 1, depth, budgetMs, ucis);
      const l = fan[0];
      return l ? { evaluation: l.evaluation, mate: l.mate, moves: l.moves } : null;
    },
    async scoreMoves(fen: string, ucis: readonly string[], depth: number): Promise<ScoredMove[]> {
      const fan = await w.analyzeFan(fen, ucis.length, depth, budgetMs, ucis);
      return fan.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves }));
    },
    /** A COST REASON'S DEEP READ (WO-DECIDER-02): the whole line, not the
     *  record's eight plies — a blow that lands six moves on is past them —
     *  with the line two depths shallower beside it (`AnalysisLine.earlier`). */
    async analyzeDeep(fen: string, depth: number, readBudgetMs?: number): Promise<StockfishAnalysis> {
      const r = await w.analyzePosition(fen, depth, readBudgetMs ?? budgetMs, DEEP_READ_PV_PLIES);
      const mate = Math.abs(r.evaluation) >= MATE_EVAL_THRESHOLD;
      return {
        bestMove: r.bestMove,
        evaluation: r.evaluation,
        isMate: mate,
        mateIn: null,
        depth: r.depth,
        topLines: [{ rank: 1, evaluation: r.evaluation, moves: r.pv, mate: storedMate(r.evaluation), depth: r.depth, earlier: r.earlier ?? null }],
        nodesPerSecond: 0,
      };
    },
    async analyzePosition(fen: string, depth: number): Promise<StockfishAnalysis> {
      const r = await w.analyzePosition(fen, depth, budgetMs);
      const mate = Math.abs(r.evaluation) >= MATE_EVAL_THRESHOLD;
      return {
        bestMove: r.bestMove,
        evaluation: r.evaluation,
        isMate: mate,
        // The pool worker carries the mate's distance inside the eval
        // (`mateDistanceOf`), not a signed mateIn; null is honest here.
        mateIn: null,
        depth: r.depth,
        topLines: [{ rank: 1, evaluation: r.evaluation, moves: r.pv, mate: storedMate(r.evaluation) }],
        nodesPerSecond: 0,
      };
    },
  }));
  let released = false;
  return {
    engines,
    release: () => { if (!released) { released = true; releasePool(workers); } },
  };
}

/** How wide the critical-moment fan is asked. THREE is the measured answer, not
 *  a thrift: we speak only when 1 or 2 moves hold, and a 3-wide fan resolves
 *  exactly those two cases — a position where all three hold is the position
 *  where nothing hinges and the coach stays silent (measured 2026-09-18: 79% of
 *  amateur-band plies). A wider fan would buy a distinction nobody speaks. */
const CRITICAL_FAN_LINES = 3;
/** Shallower and far tighter than the review's own dive: this pass visits EVERY
 *  unflagged student ply, so its per-position cost is what decides whether the
 *  read arrives during the walk or after the student has left. */
const CRITICAL_FAN_DEPTH = 14;
const CRITICAL_FAN_BUDGET_MS = 1_500;

/**
 * THE REVIEW'S CRITICAL-MOMENT PASS — the half of the game the stored record
 * cannot see.
 *
 * `MoveAnnotation` persists one eval and one best move, and the review pool
 * pins `MultiPV 1`, so review has never had a fan to count. That is not a gap
 * in coverage, it is the whole defect: review selects its question by SWING,
 * and a student who FOUND the only move has a swing of ZERO. The most
 * instructive moment in the game is therefore the one moment the existing card
 * can never ask about. This pass reads those plies directly.
 *
 * Returns an empty map when no pool worker can be had — the caller simply asks
 * no question, which is the honest outcome, never a guessed one.
 */
export async function scanCriticalMoments(args: {
  plies: ReadonlyArray<{ ply: number; fen: string; moverColor: 'w' | 'b' }>;
  rating: number;
  /** Abort a background pass when the student leaves the review. */
  signal?: AbortSignal;
}): Promise<Map<number, CriticalMomentRead>> {
  const out = new Map<number, CriticalMomentRead>();
  if (args.plies.length === 0) return out;
  // LEAVE A WORKER FOR THE REVIEW'S OWN DIVE. `acquirePool` does not queue — it
  // splices the warm set and SPAWNS the shortfall, and a fresh asm.js worker
  // costs ~45s and ~45MB on a phone. This pass is a background nicety; it must
  // never be the reason the deep dive has to spawn.
  const size = Math.max(1, Math.min(WORKER_POOL_SIZE - 1, args.plies.length));
  let workers: DedicatedWorker[] = [];
  try {
    workers = await acquirePool(size);
  } catch {
    return out; // no engine → no question. Silence beats a fabricated count.
  }
  if (workers.length === 0) return out;

  const started = Date.now();
  let next = 0;
  let failed = 0;
  const run = async (w: DedicatedWorker): Promise<void> => {
    w.newGame(); // one game's positions share the hash; clear it once
    for (;;) {
      if (args.signal?.aborted) return;
      const i = next;
      next += 1;
      if (i >= args.plies.length) return;
      const p = args.plies[i];
      try {
        // NOT `reviewBudget(...)`: the fan's determinism is a node limit inside
        // `analyzeFan`, never a lifted clock (measured 2026-09-20: unbounded, it
        // never finished before the reopen and the question never fired).
        const fan = await w.analyzeFan(p.fen, CRITICAL_FAN_LINES, CRITICAL_FAN_DEPTH, CRITICAL_FAN_BUDGET_MS, null);
        const read = readCriticalMoment({
          topLines: fan, moverColor: p.moverColor, fen: p.fen, seat: 'student',
        });
        if (read) out.set(p.ply, read);
      } catch {
        failed += 1; // one dead position must not sink the pass
      }
    }
  };

  try {
    await Promise.all(workers.map((w) => run(w)));
  } finally {
    releasePool(workers);
  }
  // NEVER RUN BLIND: an instrument that reports nothing is indistinguishable
  // from one that found nothing. Say how many plies were asked, how many
  // resolved to a real count, and how many the engine dropped.
  const resolved = [...out.values()].filter((r) => r.resolved && (r.count === 1 || r.count === 2)).length;
  void logAppAudit({
    kind: 'coach-surface-migrated',
    category: 'subsystem',
    source: 'gameAnalysisService.scanCriticalMoments',
    summary: `critical-moment fan: ${args.plies.length} plies, ${out.size} read, ${resolved} speak, ${failed} failed, ${Date.now() - started}ms`,
  });
  return out;
}

/** Review's free-board find, beside the prompted find it parallels (the one
 *  answer door, `answerRecord`, does the filing). */
export { recordFreeBoardFind } from './answerRecord';

/**
 * RECORD A PROMPTED FIND — THE FIRST WRITER OF `prompted: true`.
 *
 * David 2026-09-18: "This is gray function. Once we have data it algos."
 *
 * When the coach has already announced the moment — named the count, named the
 * stake — a move the student then produces is NOT evidence they can do it
 * unaided. `CapabilityEvidenceRecord.prompted` has been a REQUIRED field since
 * the heat map landed and nothing has ever written `true`, so every row in the
 * store is unaided evidence and the flag has never been exercised. This is its
 * first writer.
 *
 * The profile counts a prompted row as NEITHER held nor broken, so the tag
 * stays GREY, grey raises the ranker, and the coach keeps teaching it until
 * they do it on their own. That is the heat map applied to its own evidence:
 * the announcement can never inflate the model it uses to decide whether to
 * announce.
 *
 * It lives here rather than in the review component for the reason the
 * composition ceiling exists: a surface should not compose one more producer
 * to do it (`surfaceComposition.scan`, and `CoachGameReview` is AT its ceiling).
 */
export async function recordPromptedFind(args: {
  fenBefore: string;
  playedSan: string;
  moverColor: 'white' | 'black';
  /** REQUIRED — the seat the student played in the reviewed game (`recordSeat`). */
  studentSeat: 'white' | 'black';
  /** Whether the answer HELD. The record is grey either way — this only decides
   *  which outcome the row carries, for when a later policy reads them. */
  held: boolean;
  sourceGameId?: string;
}): Promise<number> {
  return recordCapabilityEvidence({
    profileId: profileForWrite(args.sourceGameId),
    fenBefore: args.fenBefore,
    playedSan: args.playedSan,
    moverColor: args.moverColor,
    studentSeat: args.studentSeat,
    // `movePlayedCleanly` turns cpLoss into the outcome; a held answer costs
    // nothing by definition, a missed one is at least a mistake.
    cpLoss: args.held ? 0 : MISTAKE_CP,
    origin: 'review',
    prompted: true,
    ...(args.sourceGameId ? { sourceGameId: args.sourceGameId } : {}),
  });
}

/** Hand workers back to the warm set for the next run; surplus past the pool
 *  width is destroyed. Arms the idle-retire timer so a warm pool that goes
 *  untouched is freed rather than held resident for the whole session. */
function releasePool(workers: readonly DedicatedWorker[]): void {
  for (const w of workers) {
    if (w.dead) continue; // torn down while leased (pagehide) — nothing to hand back
    if (_warmPool.length < WORKER_POOL_SIZE && !_warmPool.includes(w)) _warmPool.push(w);
    else w.destroy();
  }
  if (_warmPool.length > 0) scheduleIdleRetire();
}

/** 🔒 TEAR DOWN EVERY ANALYSIS WORKER — warm and leased — for `pagehide`
 *  (#21, 2026-09-20). A browser terminates a document's workers on navigation
 *  eventually; it does not free their WASM heaps before the NEXT document's
 *  engines allocate theirs. Measured on the reopened review: the previous
 *  document's 5 pool workers (kept warm for `POOL_IDLE_RETIRE_MS` = 60 s) plus
 *  the 512 MB multi reservation were still resident when the new page inited
 *  another of each, `WebAssembly.Memory()` failed, and the pthread runtime
 *  stormed 120 Workers in 5 s. Explicit `terminate()` releases the memory now.
 *  Returns how many were torn down so the caller can audit it. Safe to call
 *  twice; a later `acquirePool` simply spawns fresh. */
export function destroyAllAnalysisWorkers(): number {
  cancelIdleRetire();
  const n = _liveWorkers.size;
  for (const w of [..._liveWorkers]) w.destroy();
  _liveWorkers.clear();
  _warmPool = [];
  _warmPromise = null;
  return n;
}

/** Test hook — destroy every warm worker so a test starts cold. */
function resetAnalysisPool(): void {
  cancelIdleRetire();
  for (const w of _warmPool) w.destroy();
  _warmPool = [];
  _warmPromise = null;
}

/** Per-position search budget for the review's per-move deep work on a
 *  flagged ply (the sacrifice verify, a best-move refine the read lacked).
 *
 *  8s, not 3s (David 2026-09-06: "Set it."). What 3s bought was the wrong
 *  verdict: in-browser Stockfish stopped near depth 13 and graded 6...Nb6 (52cp
 *  at d14, 128cp at d16) a good move. A quiet position still stops the moment
 *  its depth lands. The positions themselves are read depth-bounded by the
 *  read-ahead (`startReviewReads`), not by this budget. */
const REVIEW_POSITION_BUDGET_MS = 8_000;

/** Per-position budget for the sweep's BEST-MOVE refinement — the only deep
 *  search the sweep still runs, and only on the handful of moves it graded a
 *  mistake or worse (the drills need a solution move). The eval curve itself
 *  runs at BATCH_SHALLOW_BUDGET_MS.
 *
 *  David 2026-09-05, on the native app: analysis "stuck at 1 for 4 minutes."
 *  The audit stream proved the workers were ALIVE (no wedge-respawn in 200s),
 *  just slow: at depth 16 with the 5s review budget, one ~40-move game on the
 *  iOS asm.js engine takes ~3 minutes, so the counter never leaves game 1 in a
 *  normal foreground window. It "used to be ≤30s" because the budget/depth were
 *  lower before they were raised for review accuracy — a change that quietly
 *  broke the bulk sweep on phones.
 *
 *  The bulk sweep does not need review depth: a game analysed shallow on a phone
 *  is stamped with the depth it REACHED (achievedDepth < ANALYSIS_DEPTH), so
 *  `gameNeedsAnalysis` re-picks it for a deeper pass whenever it is next opened
 *  on a faster engine (desktop). Fast-and-re-deepenable beats
 *  correct-but-never-finishes. 800ms keeps a typical 30-40 move game under ~30s
 *  and makes the counter visibly advance. `movetime` is a CEILING, so a fast
 *  desktop engine still reaches depth 16 well under it — this only bites the
 *  slow asm build, which is exactly where it must. */
const BATCH_POSITION_BUDGET_MS = 800;

/** 🔒 THE SWEEP IS A DRAFT; THE REVIEW IS THE ANALYSIS (David 2026-09-05:
 *  "decrease the depth for the batch and then dive deeper on the key moments
 *  once a single game is selected to be reviewed by the user — this is burning
 *  way too much battery and taking way too long").
 *
 *  The sweep's job is to find WHICH games and WHICH moments deserve a look. It
 *  walks every non-book ply ONCE, shallow, and stops. It does not re-search the
 *  swings it finds: on an amateur game the eval swings constantly, so a deep
 *  second pass was most of the sweep's runtime and all of its battery — spent
 *  producing precision for games the user may never open.
 *
 *  The deep search moved to where a person is actually waiting for it and has
 *  asked for it: the REVIEW of one selected game (see REVIEW_DEEP_DEPTH). */
/** 🔒 THE BUDGET IS THE DIAL, NOT THE DEPTH. We send `go depth N movetime B`
 *  and the engine stops at whichever lands first. On the asm.js build a phone
 *  runs, a middlegame position rarely reaches depth 12 inside 200ms — the clock
 *  wins — so the DEPTH ceiling mostly binds on DESKTOP, where the engine gets
 *  there in a fraction of the budget. Raising the ceiling 10 → 12 therefore
 *  costs the phone nothing and buys desktop a better curve for free, while the
 *  200ms is what actually governs the phone's battery. Tune the budget when the
 *  sweep costs too much; tune the depth when the curve is too coarse. */
const BATCH_SHALLOW_DEPTH = 12;
const BATCH_SHALLOW_BUDGET_MS = 200;

/** Depth the REVIEW re-searches its key moments at.
 *
 *  `go depth N movetime B` stops at whichever limit lands first, so N is a
 *  CEILING and REVIEW_POSITION_BUDGET_MS is the cost bound: a quiet position
 *  that reaches N early hands its budget back, and a position that cannot
 *  reach N in B stops at B with whatever depth it got. Twelve key plies × B
 *  bounds the deep pass either way — and since 2026-09-06 that pass runs in
 *  the BACKGROUND behind an already-open review (CoachReviewSessionPage
 *  deepening), so it is no longer time the student waits for.
 *
 *  Why 16 and not 14 (David's Alapin fixture, 6...Nb6, native Stockfish):
 *    d14 → 52cp   (4.6% expected points: "good" under the 5% band)
 *    d16 → 128cp  (mistake)
 *    d18 → 98cp, d20 → 78cp, d22 → 69cp  (a clear inaccuracy, stably)
 *  The 2026-09-05 note that "a depth-14 → depth-18 eval moves ~10cp" is true
 *  of quiet positions and false of exactly the ones a review exists for: the
 *  verdict on the student's own key mistake FLIPPED between 14 and 16 and
 *  stayed flagged at every depth after. 14 was the one depth that graded it
 *  a good move. 16 = ANALYSIS_DEPTH, so a completed deep pass honestly earns
 *  the ANALYSIS_DEPTH stamp it already claims. Still below BEST_MOVE_DEPTH
 *  (18): the review is not the drill-solution search. */
const REVIEW_DEEP_DEPTH = REVIEW_READ_DEPTH;
/** The grade of a move once the position before it is known to be a forced
 *  MATE for the mover (clean-pass review walk 2026-10-04, G1 29.Bxd5: graded
 *  an INACCURACY off a +12.49 read of the position before, while the refined
 *  read was mate in 11 and the move left +6.58 — a long mate the read after
 *  cannot see past). Null when the refined read is not the mover's mate. */
export function regradeAgainstMate(
  refinedBestWhiteEval: number | null | undefined,
  whiteEvalAfter: number | null | undefined,
  moverIsWhite: boolean,
  fenBefore?: string | null,
  san?: string | null,
): MoveClassification | null {
  if (!moverHadMate(refinedBestWhiteEval, moverIsWhite) || whiteEvalAfter == null) return null;
  const cost = Math.max(0, (moverIsWhite ? 1 : -1) * (capEval(refinedBestWhiteEval as number) - capEval(whiteEvalAfter)));
  return classifyCpLoss(cost, refinedBestWhiteEval, whiteEvalAfter, moverIsWhite, san?.includes('#'), fenBefore ?? null, san ?? null);
}

/** Depth a "you gave up the mate" verdict is confirmed at — a longer mate the
 *  played move keeps sits past the review's own horizon. */
const MATE_CONFIRM_DEPTH = 24;
/** A White-POV engine eval that is a forced mate for the mover. */
function moverHadMate(whiteEval: number | null | undefined, moverIsWhite: boolean): boolean {
  return whiteEval != null && Math.abs(whiteEval) >= MATE_EVAL_THRESHOLD && (moverIsWhite ? whiteEval > 0 : whiteEval < 0);
}
/** True when a "gave up the mate" reading is a HORIZON artifact: the mover had
 *  a mate before, the read after showed none, and a deeper search of the
 *  position after the move finds the mover still mating. */
export async function mateKeptDeeper(
  fenAfter: string,
  whiteEvalBefore: number | null | undefined,
  whiteEvalAfter: number | null | undefined,
  moverIsWhite: boolean,
  search: (fen: string, depth: number) => Promise<{ evaluation: number }>,
): Promise<boolean> {
  if (!moverHadMate(whiteEvalBefore, moverIsWhite) || moverHadMate(whiteEvalAfter, moverIsWhite)) return false;
  const deep = await search(fenAfter, MATE_CONFIRM_DEPTH).catch(() => null);
  return !!deep && moverHadMate(deep.evaluation, moverIsWhite);
}

/** Smallest cpLoss the SWEEP will call a slip.
 *
 *  A depth-10 eval carries roughly 30-50cp of search noise — the same size as
 *  INACCURACY_CP itself. So an "inaccuracy" read off two shallow evals is
 *  indistinguishable from the noise, and flagging it fills My Mistakes and the
 *  weakness profile with moves that were fine. The sweep therefore commits only
 *  to mistake-and-worse, which is well clear of its own noise floor. Real
 *  inaccuracies are surfaced by the review, which reads every position at
 *  REVIEW_DEEP_DEPTH before it grades (`startReviewReads`).
 *
 *  Lowering the sweep's depth without raising this floor would have been the
 *  quiet way to make the app FASTER and WRONGER. */
const BATCH_GRADE_FLOOR_CP = MISTAKE_CP;
/** How many leading positions the BULK sweep may skip evaluating: the index of
 *  the first move that leaves the opening book (= `moves.length` if the whole
 *  game is theory).
 *
 *  Indexing: fens[i] is the position BEFORE move i, so move i's cpLoss needs
 *  evals[i] and evals[i+1]. Book moves 0..K-1 classify `book` without evals, but
 *  the first NON-book move K needs fens[K] — its "before" position — evaluated.
 *  Skipping exactly fens[0..K-1] keeps that intact. (David 2026-09-05: the
 *  theory plies are ~25-40% of a game's engine time spent on a known answer.)
 *  Tradeoff, accepted: a genuine blunder inside a DB-book line is no longer
 *  re-graded by the engine in the bulk sweep — it reads `book`. The REVIEW of an
 *  opened game still evaluates every ply and keeps that catch. */
function firstNonBookPly(moves: readonly string[]): number {
  return leadingBookPlies(moves);
}

/** Consecutive position timeouts on ONE worker that mean it's wedged/dead (a
 *  live engine never times out this many in a row) — the batch then recycles it
 *  instead of grinding every remaining position through the reject. */
const WORKER_WEDGE_LIMIT = 3;

/** Thrown by analyzeGameOnWorker when its worker is wedged; the batch loop
 *  catches it, destroys + respawns the worker, and moves on (the game is left
 *  un-analyzed for the next sweep). */
/** What one game's analysis actually cost. Emitted per game so a sweep's speed
 *  is MEASURED rather than inferred.
 *
 *  🔒 WHY THIS EXISTS (David 2026-09-05, "add the audit tools"). The sweep
 *  audited nothing per game, so after a real run on his phone the only way to
 *  estimate throughput was to count `misconception-captured` side effects and
 *  read the gaps between them — which undercounts, because a game with no
 *  misconception finishes completely invisibly. That inference said ~10 games;
 *  he had actually analysed 13. A speed fix whose effect can only be guessed at
 *  cannot be verified, tuned, or defended. */
interface GameAnalysisStats {
  /** Positions in the game (fens). */
  plies: number;
  /** Positions served from the per-FEN eval cache — no engine time spent. */
  fromCache: number;
  /** Positions the engine actually searched. */
  searched: number;
  /** Leading positions skipped as opening book. */
  skippedBook: number;
  /** Slips that earned a deep best-move search (the drill solutions). */
  refined: number;
}

export class WorkerWedgedError extends Error {
  constructor(gameId: string) {
    super(`Stockfish worker wedged during analysis of game ${gameId}`);
    this.name = 'WorkerWedgedError';
  }
}

/**
 * Evaluate every position of one game ACROSS a pool of workers.
 *
 * 🔒 THE REVIEW ANALYSED ONE POSITION AT A TIME, ON THE SLOWEST ENGINE WE SHIP.
 * The pool existed only for the BATCH sweep (`analyzeAllGames`), which is the
 * path nobody is waiting on. The single-game review — the one with a person
 * staring at a progress bar — walked its ~66 positions sequentially through the
 * singleton. Measured on David's iPhone: 216 seconds, and PostHog says 11 of
 * his 14 reviews were abandoned before they finished.
 *
 * A work QUEUE, not a fixed split: positions differ by an order of magnitude in
 * cost, so handing worker N every Nth position leaves one worker grinding a
 * tactical middlegame while the others idle. Each worker takes the next index
 * whenever it comes free.
 *
 * Returns null when no pool could be spawned — the caller falls back to the
 * sequential singleton, which is exactly today's behaviour and always works.
 */
async function evaluateFensPooled(
  fens: string[],
  onPosition?: (current: number, total: number) => void,
  /** Per-position movetime for the pool workers. Review keeps the 5s default;
   *  the bulk sweep passes BATCH_POSITION_BUDGET_MS. */
  budgetMs: number = reviewBudget(REVIEW_POSITION_BUDGET_MS),
  /** Search depth for this pass. The sweep and the review's curve pass run
   *  shallow; only the review's key-moment dive runs deep. */
  depth: number = ANALYSIS_DEPTH,
): Promise<{ evals: (number | null)[]; pvs: string[][]; achievedDepth: number } | null> {
  const size = Math.max(1, Math.min(WORKER_POOL_SIZE, fens.length));
  let workers: DedicatedWorker[] = [];
  try {
    workers = await acquirePool(size);
  } catch {
    // Pool unavailable on this device — the singleton path still works.
    return null;
  }

  const evals: (number | null)[] = fens.map(() => null);
  // 🔒 THE LINE WAS ALWAYS HERE AND WE THREW IT AWAY (2026-09-21).
  //
  // `analyzePosition` returns `{evaluation, bestMove, depth, pv}`. This loop
  // kept the first and the third and dropped the PV on the floor — the same
  // shape as `computeBoardDelta` losing its squares at the boundary, and
  // `classifyMoveFull` losing preMoveEval/postMoveEval at the call site.
  //
  // What it cost: `deepPv` was filled ONLY by the review's key-moment dive, and
  // a COLD open runs `{sweepOnly: true}` which skips that dive entirely. So the
  // FIRST review of a game — the one a student actually reads — carried no
  // punishing line on any ply, and every PV-gated reasoning fundamental
  // declined with "punishing PV is 0 plies, needs 3". Not a tight gate: an
  // absent input. The dive does run afterwards, behind the open review, but
  // `CoachReviewSessionPage` deliberately holds its refresh "for next open"
  // rather than rewriting the tape mid-walk — so open 1 could never teach it.
  //
  // This costs NO extra engine time: it is the line from the search already
  // run. It is a FLOOR at sweep depth; the dive still overwrites the key plies
  // at REVIEW_DEEP_DEPTH.
  const pvs: string[][] = fens.map(() => []);
  let achievedDepth = Number.POSITIVE_INFINITY;
  let next = 0;
  let done = 0;

  const run = async (w: DedicatedWorker): Promise<void> => {
    w.newGame(); // one game's positions share the hash; clear it once
    for (;;) {
      const i = next;
      next += 1;
      if (i >= fens.length) return;
      try {
        const a = await w.analyzePosition(fens[i], depth, budgetMs);
        evals[i] = a.evaluation;
        pvs[i] = a.pv.length ? a.pv : (a.bestMove ? [a.bestMove] : []);
        if (Number.isFinite(a.depth) && a.depth > 0) achievedDepth = Math.min(achievedDepth, a.depth);
      } catch {
        evals[i] = null; // one dead position must not sink the whole review
      }
      done += 1;
      onPosition?.(done, fens.length);
    }
  };

  try {
    await Promise.all(workers.map((w) => run(w)));
  } finally {
    releasePool(workers); // stay warm for the next review / sweep
  }
  return {
    evals,
    pvs,
    achievedDepth: Number.isFinite(achievedDepth) ? Math.min(achievedDepth, depth) : 0,
  };
}

// ─── Core Analysis ──────────────────────────────────────────────────────────

/**
 * Analyze a single game with a dedicated worker.
 * Evaluates every position sequentially on this worker, then classifies each move.
 */
export async function analyzeGameOnWorker(
  game: GameRecord,
  worker: DedicatedWorker,
): Promise<{ annotations: MoveAnnotation[]; achievedDepth: number; stats: GameAnalysisStats } | null> {
  const { fens, moves } = replayPgnToFens(game.pgn);
  if (fens.length < 2) return null;
  worker.newGame(); // once per game, never per position

  // 🔒 BUDGET THE SEARCH HERE TOO, OR THE POOL FIX BECOMES A DATA BUG.
  //
  // This asked for an uncapped `go depth 16` against `analyzePosition`'s hard
  // 10s reject. That was survivable while the pool only ever ran the fast WASM
  // build — but the pool now resolves the build per device, so on iOS it runs
  // asm.js, where a complex middlegame does not reach depth 16 in ten seconds.
  //
  // The failure would have been SILENT and worse than the slowness it replaced:
  // a rejected position pushes `null`, a null eval pair classifies as `good`,
  // and the game is then written back `fullyAnalyzed`. Every move in a chunk of
  // the user's library marked fine, permanently, with nothing logged.
  //
  // With a budget the search returns the depth it reached instead of throwing,
  // and the caller stamps THAT — so a game analysed on a slow engine stays
  // re-analysable rather than being frozen shallow behind a depth-16 claim.
  // 🔒 WEDGED-WORKER GUARD (R1, David 2026-09-01 — "analysis stalls at 1/629,
  // Stop works but the loop doesn't advance"). A live engine ALWAYS resolves a
  // position inside its budget; a position REJECT means it blew the budget+4s.
  // When iOS kills a worker (memory pressure) it stops posting messages, so
  // EVERY remaining position then waits the full ~9s reject — a 40-move game
  // becomes ~6 min of dead waits and the batch looks frozen. Three straight
  // timeouts is a dead worker, not a hard position: bail so the caller RECYCLES
  // the worker instead of grinding the whole game (and every game after it, on
  // the same dead worker) through the timeout.
  let consecutiveTimeouts = 0;
  const search = async (
    i: number,
    depth: number,
    budgetMs: number,
  ): Promise<{ evaluation: number; bestMove: string; depth: number; pv: string[]; earlier?: { depth: number; moves: string[] } | null } | null> => {
    // A review holds the engine: yield before every position, not only
    // between games (see holdBatchAnalysis).
    await waitWhilePaused();
    try {
      const r = await worker.analyzePosition(fens[i], depth, budgetMs);
      consecutiveTimeouts = 0;
      return r;
    } catch (e) {
      if (e instanceof Error && /timed out/i.test(e.message)) {
        if (++consecutiveTimeouts >= WORKER_WEDGE_LIMIT) throw new WorkerWedgedError(game.id);
      } else {
        consecutiveTimeouts = 0;
      }
      return null;
    }
  };

  // Skip the engine on opening-BOOK positions (David 2026-09-05, "still too
  // slow"): the first ~10-16 plies are theory and classify as `book` anyway, so
  // evaluating them is ~25-40% of a game's engine time spent on a known answer.
  // We stop skipping at the first NON-book move's "before" position (fens[K]),
  // which it needs for its cpLoss — see firstNonBookPly. A skipped position
  // stays null, and a null eval pair on a book move classifies `book` below.
  const skipBook = firstNonBookPly(moves);

  // ── EVAL CACHE: a position this device already scored is not re-searched. A
  // cached DEEP eval satisfies both passes at once. (positionEvalCache.ts)
  const cached = await lookupPositionEvals(fens, BATCH_SHALLOW_DEPTH);
  // ONE VERDICT PER MOVE: a move Learn (or an earlier review) already graded
  // keeps that grade — see moveVerdictStore.
  const storedVerdicts = await getVerdicts(moves.map((m, i) => verdictKey(fens[i], m)));
  const toStore: EvalToStore[] = [];

  // ── THE SWEEP'S ONE PASS. Shallow, every non-book ply, then done. There is
  // deliberately no second pass here: see BATCH_SHALLOW_DEPTH.
  const evals: (number | null)[] = fens.map(() => null);
  /** 🔒 THE BATCH PATH DROPPED ITS LINE TOO (2026-09-21) — the SAME defect as
   *  the review curve pass, two hundred lines apart, which is why both were
   *  fixed together rather than one being spot-patched.
   *
   *  PLAN recorded as a measured bound that "the batch path carries no PV at
   *  all, so `calculation-depth` cannot fire there whatever the floor is". That
   *  was true and it was not a property of the batch — `analyzePosition` has
   *  always returned the line and `search`'s own return TYPE declared it away.
   *  This is the path every IMPORTED game takes, so it is the larger population
   *  by far: the 367-slip PostHog measurement behind OWED-1 came from real
   *  users, most of whose games arrive by import.
   *
   *  Costs no extra engine time — it is the line from the search already run. */
  const pvs: string[][] = fens.map(() => []);
  /** The free second read of each line (`AnalysisLine.earlier`), kept beside
   *  it on a flagged ply so the record can name a line past two moves. */
  const earlierAt: (string[] | null)[] = fens.map(() => null);
  const depthAt: number[] = fens.map(() => 0);
  for (let i = skipBook; i < fens.length; i++) {
    if (_abortAnalysis) return null;
    const hit = cached.get(i);
    if (hit) { evals[i] = hit.evaluation; depthAt[i] = hit.depth; if (hit.pv?.length) pvs[i] = hit.pv; continue; }
    const r = await search(i, BATCH_SHALLOW_DEPTH, BATCH_SHALLOW_BUDGET_MS);
    if (!r) continue;
    evals[i] = r.evaluation;
    pvs[i] = r.pv.length ? r.pv : (r.bestMove ? [r.bestMove] : []);
    earlierAt[i] = r.earlier?.moves?.length ? r.earlier.moves : null;
    depthAt[i] = r.depth;
    if (Number.isFinite(r.depth) && r.depth > 0) toStore.push({ fen: fens[i], evaluation: r.evaluation, depth: r.depth, pv: pvs[i] });
  }

  // Stamped with the depth the sweep actually reached — which is BELOW
  // ANALYSIS_DEPTH by design. That is the mechanism that makes the deep dive
  // happen: `gameNeedsAnalysis({ depthUpgrade: true })` sees a shallow stamp and
  // re-analyses the game when it is OPENED, and that re-analysis is the review's
  // deep pass. The sweep is a draft that says so in the record.
  let achievedDepth = Number.POSITIVE_INFINITY;
  for (let i = skipBook; i < fens.length; i++) {
    if (evals[i] !== null && depthAt[i] > 0) achievedDepth = Math.min(achievedDepth, depthAt[i]);
  }

  // Build annotations + collect best-move lookups for mistakes
  const annotations: MoveAnnotation[] = [];
  const mistakeIndices: number[] = [];
  // BOOK-move exemption (David 2026-08-28): a theory move is never an error.
  // One definition of theory for every grader: what masters play
  // (`leadingBookPlies`), the name DB only where masters are unknown.
  const bookPlies = leadingBookPlies(moves);

  for (let moveIdx = 0; moveIdx < moves.length; moveIdx++) {
    const isWhiteMove = moveIdx % 2 === 0;
    const color: 'white' | 'black' = isWhiteMove ? 'white' : 'black';
    const moveNumber = Math.floor(moveIdx / 2) + 1;

    const evalBefore = evals[moveIdx];
    const evalAfter = evals[moveIdx + 1];

    let classification: MoveClassification = 'good';

    const moveIsBook = moveIdx < bookPlies;

    if (evalBefore !== null && evalAfter !== null) {
      // cpLoss is clamped through capEval so a mate score (±30000) can't
      // inflate the stored/aggregated centipawn-loss (David 2026-08-28:
      // "make sure the mistakes are accurate" — a single mate-conversion
      // was blowing up avgCpLoss). RAW evals still go to classifyCpLoss so
      // it keeps detecting the mate for brilliant/blunder grading.
      const cpLoss = isWhiteMove
        ? capEval(evalBefore) - capEval(evalAfter)
        : capEval(evalAfter) - capEval(evalBefore);
      const graded = classifyCpLoss(cpLoss, evalBefore, evalAfter, isWhiteMove, moves[moveIdx]?.includes('#'), fens[moveIdx], moves[moveIdx]);
      // BOOK exemption (David 2026-08-28: "Move 1 or 2 shouldn't be auto
      // marked as mistakes … don't just code to never show an error in the
      // first 2 moves"). A theory move is not flagged for opening eval-NOISE
      // (inaccuracy / mistake magnitude) — but a genuine BLUNDER still
      // surfaces even in a "named" line: 2.Qh5 (Wayward Queen) is in the DB
      // yet drops 400cp, and the student should see that. So book downgrades
      // everything below a blunder; blunder/brilliant/great grade normally.
      // SHALLOW-NOISE FLOOR — see BATCH_GRADE_FLOOR_CP. A slip smaller than the
      // sweep's own search noise is not a finding, it IS the noise.
      const belowShallowFloor = graded === 'inaccuracy' && cpLoss < BATCH_GRADE_FLOOR_CP;
      if (moveIsBook && (graded === 'good' || graded === 'inaccuracy' || graded === 'mistake')) {
        classification = 'book';
      } else if (belowShallowFloor) {
        classification = 'good';
      } else {
        classification = graded;
        if (cpLoss >= BATCH_GRADE_FLOOR_CP && graded !== 'brilliant' && graded !== 'great' && graded !== 'good') {
          mistakeIndices.push(moveIdx);
        }
      }
    } else if (moveIsBook) {
      classification = 'book'; // theory move, evals unavailable — still not a mistake
    }

    annotations.push({
      moveNumber,
      color,
      san: moves[moveIdx],
      // THE QUIET SET-UP, read on EVERY move off this position's own line, so
      // the record poses it whether the move held or missed it (2026-11-08).
      quietSetUp: setUpPosed(fens[moveIdx], pvs[moveIdx] ?? []),
      // Evals stored in CENTIPAWNS (White POV) — the unit Stockfish
      // returns natively and every downstream threshold (BLUNDER_CP,
      // MISS_EVAL_THRESHOLD, MIN_EVAL_SWING, winPercent's sigmoid
      // coefficient) is calibrated for. Pre-fix records that stored
      // pawn-units (evalAfter / 100) are flagged for re-analysis via
      // the missing `bestMoveEval` field in `gameNeedsAnalysis`.
      evaluation: evalAfter !== null ? evalAfter : null,
      bestMove: null,
      // `bestMoveEval` = engine's read of the position BEFORE this move
      // (i.e., what the player could have achieved with best play),
      // same cp/White-POV unit as `evaluation`. Shallow value for
      // non-mistakes; refined to BEST_MOVE_DEPTH for mistakes below.
      bestMoveEval: evalBefore !== null ? evalBefore : null,
      classification,
      comment: null,
      // The punishing line after the played move, on flagged plies only —
      // byte-for-byte the contract the review path persists (`pv.afterPlayed`
      // / `pv.afterBest`), so `attributePrinciples` reads one shape whichever
      // path recorded the game. `afterBest` is empty here: the best move is
      // not refined yet; the refinement below fills it from its own search
      // (`keepBestLine`) — only when that line STARTS with the best move.
      ...((classification === 'inaccuracy' || classification === 'mistake' || classification === 'blunder')
        && (pvs[moveIdx + 1]?.length ?? 0) > 0
        ? { pv: { afterPlayed: pvs[moveIdx + 1], afterBest: [] as string[], depth: depthAt[moveIdx + 1] ?? 0, ...(earlierAt[moveIdx + 1] ? { earlierPlayed: earlierAt[moveIdx + 1] as string[] } : {}) } }
        : {}),
    });
  }

  // Get best moves + refined evals for mistakes (deeper analysis)
  for (const moveIdx of mistakeIndices) {
    if (_abortAnalysis) return null;
    // A cached best-move search at this position is as good as running one.
    const hit = cached.get(moveIdx);
    if (hit?.bestMove && hit.depth >= BEST_MOVE_DEPTH) {
      const hitSame = bestMoveEqualsPlayed(fens[moveIdx], moves[moveIdx], hit.bestMove);
      annotations[moveIdx].bestMove = hitSame ? null : hit.bestMove;
      annotations[moveIdx].bestMoveEval = hit.evaluation;
      if (hitSame) annotations[moveIdx].classification = 'good';
      else keepBestLine(annotations[moveIdx], fens[moveIdx], hit.pv, hit.depth, null);
      continue;
    }
    try {
      // Budgeted like the eval pass — this is the BULK sweep. An uncapped
      // depth-18 search here costs up to the ~10s hard reject PER MISTAKE on the
      // asm build, which is the other half of the "3 minutes a game" slowdown
      // (David 2026-09-05). The refined best move is re-deepened with the game
      // when it's next opened on a fast engine, same as the eval curve.
      const result = await worker.analyzePosition(fens[moveIdx], BEST_MOVE_DEPTH, BATCH_POSITION_BUDGET_MS);
      const same = !!result.bestMove && bestMoveEqualsPlayed(fens[moveIdx], moves[moveIdx], result.bestMove);
      annotations[moveIdx].bestMove = same ? null : result.bestMove;
      // The deeper search played it too — not a mistake (see the review path).
      if (same) annotations[moveIdx].classification = 'good';
      else keepBestLine(annotations[moveIdx], fens[moveIdx], result.pv, result.depth, result.earlier?.moves ?? null);
      // Overwrite the shallow bestMoveEval with the deeper-depth value
      // for this position. Same engine, deeper search — keeps the swing
      // math (detectMisses / detectMissedTactics) on the most reliable
      // number available for the moves where it actually matters.
      annotations[moveIdx].bestMoveEval = result.evaluation;
      if (Number.isFinite(result.depth) && result.depth > 0) {
        toStore.push({ fen: fens[moveIdx], evaluation: result.evaluation, depth: result.depth, bestMove: result.bestMove, pv: result.pv });
      }
    } catch {
      // Leave bestMove null + keep the shallow bestMoveEval
    }
  }

  if (toStore.length > 0) await storePositionEvals(toStore);

  // ONE VERDICT PER MOVE — applied LAST, after the best-move refinement above
  // (which downgrades a move the deeper search also plays): a move already
  // graded keeps its grade; its stored best move fills in where none was found.
  annotations.forEach((a, i) => {
    const sv = storedVerdicts.get(verdictKey(fens[i], moves[i]));
    if (!sv) return;
    const next = applyVerdict(a.classification, sv, a.classification === 'book');
    // ONE READ PER POSITION (unity U4): a fault names the stored best move —
    // the one the student was told — even where this search found another.
    if (isFaultClass(next) && sv.bestUci && sv.bestUci !== a.bestMove) {
      a.bestMove = sv.bestUci;
      // The kept line was searched for the other move.
      if (a.pv) a.pv = { ...a.pv, afterBest: [] };
    }
    if (next === a.classification) return;
    a.classification = next;
    if (!isFaultClass(next)) a.bestMove = null;
  });

  return {
    annotations,
    achievedDepth: Number.isFinite(achievedDepth) ? Math.min(achievedDepth, ANALYSIS_DEPTH) : 0,
    stats: {
      plies: fens.length,
      fromCache: cached.size,
      searched: Math.max(0, fens.length - skipBook - cached.size),
      skippedBook: skipBook,
      refined: mistakeIndices.length,
    },
  };
}

/** The runner-up's distance below the best move at `fen`, mover's view (cp).
 *  Infinity never: a position with one legal move is forced, not great, so it
 *  returns null. Remembered per position for the session. */
const _onlyMoveGapCache = new Map<string, number | null>();
async function onlyMoveGapCp(
  fen: string,
  worker: () => Promise<DedicatedWorker | null>,
  budgetMs: number,
): Promise<number | null> {
  const key = evalCacheKey(fen);
  if (_onlyMoveGapCache.has(key)) return _onlyMoveGapCache.get(key) ?? null;
  let gap: number | null = null;
  try {
    const board = new Chess(fen);
    if (board.moves().length > 1) {
      const w = await worker();
      if (w) {
        const fan = await w.analyzeFan(fen, 2, REVIEW_DEEP_DEPTH, budgetMs, null);
        if (fan.length >= 2) {
          const sign = board.turn() === 'w' ? 1 : -1;
          const scores = fan.map((l) => sign * capEval(l.evaluation)).sort((a, b) => b - a);
          gap = scores[0] - scores[1];
        }
      }
    }
  } catch { gap = null; }
  _onlyMoveGapCache.set(key, gap);
  return gap;
}

/** THE MOVES A PLAYER WEIGHS, READ (`weighedMoves`, 2026-11-05). One wide
 *  read scores every legal move (the depth the human model was fitted on),
 *  the model picks the moves a player weighs there — at a club player's eye,
 *  a stronger one's and a beginner's, so the record serves any rating — and
 *  ONE fan at review depth reads each of them, the move played among them.
 *  Remembered per position for the session, so a regrade never pays twice. */
const WEIGH_WIDE_DEPTH = 10;
const _weighCache = new Map<string, StoredWeighReads | null>();
export async function weighedReads(
  fen: string,
  playedSan: string,
  worker: () => Promise<DedicatedWorker | null>,
  budgetMs: number,
): Promise<StoredWeighReads | null> {
  const key = `${evalCacheKey(fen)}|${playedSan}`;
  if (_weighCache.has(key)) return _weighCache.get(key) ?? null;
  let out: StoredWeighReads | null = null;
  try {
    const board = new Chess(fen);
    const legal = board.moves().length;
    const w = legal > 1 ? await worker() : null;
    if (w) {
      const wide = await w.analyzeFan(fen, legal, WEIGH_WIDE_DEPTH, budgetMs, null);
      // The engine reports White's view; the model reads the mover's.
      const ucis = weighCandidateUcis(fen, playedSan, wide.filter((l) => !!l.moves[0]).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate })), foldScore);
      if (ucis.length >= 2) {
        const fan = await w.analyzeFan(fen, ucis.length, REVIEW_DEEP_DEPTH, budgetMs, ucis);
        const reads = fan.filter((l) => l.moves.length > 0 && l.bound === null).map((l) => ({ moves: l.moves, evaluation: l.evaluation, mate: l.mate }));
        const depth = Math.min(...fan.map((l) => l.depth ?? 0));
        if (reads.length >= 2 && depth > 0) {
          const inner = await innerTryReads(w, fen, playedSan, reads, budgetMs);
          out = { depth, reads, ...(inner.length ? { inner } : {}) };
        }
      }
    }
  } catch { out = null; }
  _weighCache.set(key, out);
  return out;
}

/** THE SWAPPED ORDERS, READ (`moveOrder`, mirror build 11, 2026-12-16): on a
 *  move's board, each follow-up the record does not already hold a read of
 *  (`swappedOrder.orderFollowUps` — the mover's next move in the engine's line
 *  after the move, the mover's next move in the game, the best line's
 *  follow-up) played FIRST, read in ONE search restricted to those moves. So
 *  Review says "X before Y, and why the other order fails" off the record, as
 *  the lesson does off its own read. One extra search per non-book move with
 *  any follow-up left unread; remembered per board for the session. */
const _orderCache = new Map<string, StoredOrderReads | null>();
export async function orderReadsFor(
  fen: string,
  follows: readonly OrderFollowUp[],
  /** The depth of the board's weighed reads, where a follow-up was read there
   *  (its read is that one); null when the board was not weighed. */
  weighedDepth: number | null,
  worker: () => Promise<DedicatedWorker | null>,
  budgetMs: number,
): Promise<StoredOrderReads | null> {
  const ucis = follows.filter((f) => f.read).map((f) => f.uci);
  const gameNext = follows.find((f) => f.role === 'game')?.uci ?? null;
  if (ucis.length === 0) return gameNext && weighedDepth ? { depth: weighedDepth, reads: [], gameNext } : null;
  const key = `${evalCacheKey(fen)}|${ucis.join(',')}|${gameNext ?? ''}`;
  if (_orderCache.has(key)) return _orderCache.get(key) ?? null;
  let out: StoredOrderReads | null = null;
  try {
    const w = await worker();
    if (w) {
      const fan = await w.analyzeFan(fen, ucis.length, REVIEW_DEEP_DEPTH, budgetMs, [...ucis]);
      const reads = fan.filter((l) => l.moves.length >= 2 && l.bound === null && ucis.includes(l.moves[0])).map((l) => ({ moves: [...l.moves], evaluation: l.evaluation, mate: l.mate }));
      const depth = Math.min(...fan.map((l) => l.depth ?? 0));
      if (reads.length > 0 && depth > 0) out = { depth, reads, gameNext };
    }
  } catch { out = null; }
  _orderCache.set(key, out);
  return out;
}

/** THE INNER BOARDS OF THE TOP TRIES (2026-12-08): the shot inside a try is
 *  often one or two plies into its line ("after gxf3, if …Bd6, f4 and e5
 *  forks"), on a board the weighing read never searched. Bounded: the
 *  `INNER_TRIES` best tries other than the move played, the boards
 *  `INNER_PLIES` plies into each line, the candidates there picked by the
 *  same human model (`weighCandidateUcis`) and each read once — the engine
 *  through the same worker. */
async function innerTryReads(w: DedicatedWorker, fen: string, playedSan: string, reads: ReadonlyArray<{ moves: readonly string[]; evaluation: number; mate: number | null }>, budgetMs: number): Promise<NonNullable<StoredWeighReads['inner']>> {
  const out: NonNullable<StoredWeighReads['inner']> = [];
  for (const b of innerBoards(fen, playedSan, reads)) {
    try {
      const legal = new Chess(b.fen).moves().length;
      const wide = await w.analyzeFan(b.fen, legal, WEIGH_WIDE_DEPTH, budgetMs, null);
      const ucis = weighCandidateUcis(b.fen, null, wide.filter((l) => !!l.moves[0]).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate })), foldScore);
      if (ucis.length < 2) continue;
      const fan = await w.analyzeFan(b.fen, ucis.length, REVIEW_DEEP_DEPTH, budgetMs, ucis);
      const rs = fan.filter((l) => l.moves.length > 0 && l.bound === null).map((l) => ({ moves: [...l.moves], evaluation: l.evaluation, mate: l.mate }));
      if (rs.length >= 2) out.push({ path: b.path, reads: rs });
    } catch { /* a board the worker could not read stays unread */ }
  }
  return out;
}

/**
 * Fallback: analyze a single game with the singleton engine (no pool).
 */
async function analyzeGamePositions(
  game: GameRecord,
  onPosition?: (current: number, total: number) => void,
  /** Per-position time cap for BULK callers. When set, BOTH the pool pass and
   *  the sequential singleton fallback are budgeted (via analyzeWithBudget) —
   *  the native ios-native singleton has no SEARCH_BUDGET_MS entry, so without
   *  this it runs an uncapped depth-16 search (~1.5s/position, ~60s a game;
   *  David 2026-09-05: "4 games in 4 minutes — too slow"). The review path
   *  (analyzeSingleGame) leaves it undefined and keeps full depth. */
  positionBudgetMs?: number,
  opts: {
    /** Grade ONLY from reads already in the eval cache — the review's own
     *  read-ahead (`startReviewReads`). No curve search and no key-moment dive
     *  runs: a ply with no read is left ungraded rather than graded off a draft
     *  (2026-10-13). The deep per-move work on flagged plies (the cost, the
     *  best move, a sacrifice's verify) still runs — it is review-depth already. */
    readsOnly?: boolean;
    /** Read the moves a player weighs at each move (`weighedReads`): the
     *  review's full grade does, stored with the game; the read-ahead's grade
     *  of the first moves does not, so the walk starts as soon as before. */
    weigh?: boolean;
  } = {},
): Promise<{ annotations: MoveAnnotation[]; achievedDepth: number; depthAt: number[]; bookPlies: number } | null> {
  const { fens, moves } = replayPgnToFens(game.pgn);
  if (fens.length < 2) return null;

  try {
    await stockfishEngine.initialize();
  } catch {
    return null;
  }

  // 🔒 RECORD THE DEPTH THE SEARCH ACTUALLY REACHED, NOT THE ONE WE ASKED FOR.
  //
  // `analyzePosition` is bounded by a per-variant `movetime` budget, so on a
  // slow engine the search returns whatever depth it got to when the clock ran
  // out — `ANALYSIS_DEPTH` is a ceiling, not a promise.
  //
  // Measured on David's iPhone 2026-08-11 (PostHog, his own review URL): iOS
  // routes to the asm.js build BY DESIGN — the WASM builds `call_indirect`-trap
  // on WebKit — and asm gets a 5s budget per position. His 66-position review
  // took 216s, ~3.3s a position: the searches were running to the clock, not
  // to depth 16.
  //
  // The record was then stamped `analysisDepth: ANALYSIS_DEPTH` regardless. So
  // an iPhone review claimed a depth it never reached, `gameNeedsAnalysis` read
  // it as current, and the game could NEVER be re-deepened — not on a desktop,
  // not ever. The shallow numbers were frozen in as if they were the deep ones.
  // Accuracy is computed off these evals, which is the metric he raised the
  // depth to fix in the first place.
  //
  // Stamping what we got means a game analysed on the phone is re-analysed when
  // it is next opened somewhere the full depth is reachable.
  // PARALLEL FIRST. The pool cuts the wait by its width (2 on a phone, up to 6
  // on desktop); the sequential singleton below is the fallback for any device
  // where the pool can't spawn — which is what every device did until the pool
  // stopped hardcoding a build iOS can't run.
  // 🔒 THE REVIEW IS WHERE THE DEEP SEARCH LIVES NOW (David 2026-09-05: "dive
  // deeper on the key moments once a single game is selected to be reviewed").
  //
  // The old review searched ALL ~66 plies at ANALYSIS_DEPTH with a 5s budget
  // each: 216 seconds measured on David's iPhone, of which the overwhelming
  // majority went on proving that quiet moves were quiet. PostHog said 11 of his
  // 14 reviews were abandoned before they finished.
  //
  // Now it walks the curve CHEAPLY — and mostly for free, because the sweep
  // already cached those very positions — then re-searches only the moments that
  // moved the eval, at REVIEW_DEEP_DEPTH, which is DEEPER than the old pass. Ten
  // positions get a harder look than sixty-six used to get.
  const isReview = positionBudgetMs === undefined;
  // BULK callers skip the engine on opening-book positions (see firstNonBookPly
  // + the note in analyzeGameOnWorker). The REVIEW keeps every ply, so its
  // eval-curve graph has no opening gap.
  const skipBook = isReview ? 0 : firstNonBookPly(moves);
  const curveBudgetMs = reviewBudget(positionBudgetMs ?? BATCH_SHALLOW_BUDGET_MS);

  /** The cheap curve: one eval per ply. */
  const evals: (number | null)[] = fens.map(() => null);
  /** Deep re-searches, by ply. Null where the curve value still stands. */
  const deep: (number | null)[] = fens.map(() => null);
  /** Best move the deep dive found at each re-searched ply (UCI). The dive
   *  already ran a REVIEW_DEEP_DEPTH search at every flagged ply's "before"
   *  position, so the best-move refinement below can reuse it instead of
   *  spending a SECOND full-budget search per flagged ply — on the asm.js
   *  build that second search never reached BEST_MOVE_DEPTH anyway, so it
   *  ran the whole REVIEW_POSITION_BUDGET_MS every time (David 2026-09-05:
   *  "very long initial analysis"). */
  const deepBest: (string | null)[] = fens.map(() => null);
  /** The engine's principal variation (UCI) at each ply — persisted on flagged
   *  annotations so the fundamentals attributor can corroborate its board-proved
   *  verdict with the line the engine actually plays.
   *
   *  🔒 RENAMED FROM `deepPv` 2026-09-21, because the name had become a lie and
   *  the lie was the bug. It was filled ONLY by the key-moment dive, and a cold
   *  open skips the dive — so on the first review of a game this array was
   *  entirely empty and every PV-gated fundamental declined for want of input.
   *  It is now filled at SWEEP depth for every ply by `evaluateFensPooled` (the
   *  line comes free with a search already run) and OVERWRITTEN at
   *  REVIEW_DEEP_DEPTH on the plies the dive visits. So: a floor everywhere, a
   *  deep line where it matters, and a name that no longer claims more than it
   *  holds. */
  const pvAt: string[][] = fens.map(() => []);
  /** Each line's free second read (`AnalysisLine.earlier`), set only beside
   *  the line it was searched with — a line from another search carries none. */
  const earlierAt: (string[] | null)[] = fens.map(() => null);
  const depthAt: number[] = fens.map(() => 0);
  const toStore: EvalToStore[] = [];
  let achievedDepth = Number.POSITIVE_INFINITY;

  // ── CURVE PASS (cache-first). A position the sweep already scored costs
  // nothing here, which is why the review of a swept game starts near-instantly.
  // The read-ahead stores the depth each read REACHED, and the cache keeps the
  // deepest read of a position, so under `readsOnly` every cached read counts.
  const cached = await lookupPositionEvals(fens, opts.readsOnly ? 1 : BATCH_SHALLOW_DEPTH);
  const storedVerdicts = await getVerdicts(moves.map((m, i) => verdictKey(fens[i], m)));
  const verdictsToSave: Parameters<typeof saveVerdict>[0][] = [];
  cached.forEach((hit, i) => {
    if (i < skipBook) return;
    evals[i] = hit.evaluation;
    depthAt[i] = hit.depth;
    // The line comes back with the eval (it used to be dropped at this
    // boundary, so a re-opened review had no punishing line on any ply the
    // dive did not re-search — see PositionEvalRecord.pv).
    if (hit.pv?.length) { pvAt[i] = hit.pv; earlierAt[i] = hit.earlier?.length ? hit.earlier : null; }
    if (hit.depth >= REVIEW_DEEP_DEPTH) {
      deep[i] = hit.evaluation;
      // The review-depth read carries its own best move: reuse it rather than
      // spend a second, deeper search on every flagged ply.
      if (hit.bestMove) deepBest[i] = hit.bestMove;
    }
  });
  const pendingIdx: number[] = [];
  for (let i = skipBook; i < fens.length; i++) if (evals[i] === null) pendingIdx.push(i);

  const pooled = pendingIdx.length === 0 || opts.readsOnly
    ? { evals: [] as (number | null)[], pvs: [] as string[][], achievedDepth: BATCH_SHALLOW_DEPTH }
    : await evaluateFensPooled(pendingIdx.map((i) => fens[i]), onPosition, curveBudgetMs, BATCH_SHALLOW_DEPTH);
  if (pooled) {
    pendingIdx.forEach((i, k) => {
      const e = pooled.evals[k] ?? null;
      evals[i] = e;
      // The sweep's own line, as a FLOOR under `pvAt` — see the note in
      // `evaluateFensPooled`. The key-moment dive overwrites these at depth;
      // a ply the dive never visits keeps this one instead of nothing, which
      // is what lets a COLD-opened review teach a reasoning fundamental.
      // A ply served from the eval CACHE has no PV (the cache stores eval +
      // depth + bestMove, not the line) and stays empty — honest, and the
      // cold-open case this exists for is by definition uncached.
      const pv = pooled.pvs[k];
      if (pv && pv.length) { pvAt[i] = pv; earlierAt[i] = null; }
      if (e !== null && pooled.achievedDepth > 0) {
        depthAt[i] = pooled.achievedDepth;
        toStore.push({ fen: fens[i], evaluation: e, depth: pooled.achievedDepth, pv: pvAt[i] });
      }
    });
  } else {
    for (let i = 0; i < fens.length; i++) {
      onPosition?.(i + 1, fens.length);
      if (i < skipBook || evals[i] !== null) continue;
      const fen = fens[i];
      try {
        // Budgeted on BOTH paths now — the fast native engine otherwise runs the
        // curve pass uncapped. analyzeWithBudget force-stops at the budget and
        // recovers a dead worker, so neither path can crawl or hang.
        const analysis: StockfishAnalysis = await stockfishEngine.analyzeWithBudget(fen, BATCH_SHALLOW_DEPTH, curveBudgetMs);
        evals[i] = analysis.evaluation;
        // The fallback keeps its line too — the same floor the pool path lays.
        const line = analysis.topLines?.[0]?.moves ?? [];
        const earlier = analysis.topLines?.[0]?.earlier?.moves ?? null;
        if (line.length) { pvAt[i] = line; earlierAt[i] = earlier?.length ? earlier : null; }
        if (Number.isFinite(analysis.depth) && analysis.depth > 0) {
          depthAt[i] = analysis.depth;
          toStore.push({ fen, evaluation: analysis.evaluation, depth: analysis.depth, pv: line, earlier });
        }
      } catch {
        evals[i] = null;
      }
    }
  }

  // ── THE DEEP DIVE (review only): every moment the curve says could matter.
  // selectCriticalPlies picks BOTH ends of each swing, so a graded pair is
  // always two evals of the SAME depth — mixing a deep "before" with a shallow
  // "after" would read the depth difference itself as an inaccuracy.
  // ── EVERY DEEP SEARCH THIS REVIEW MAKES RUNS ON ONE DEDICATED POOL WORKER —
  // the key-moment dive, the sound-sacrifice verify and the best-move refine.
  //
  // The dive was moved off the SINGLETON on 2026-09-06 because it runs BEHIND
  // an open review and the singleton is the engine every live ask uses (the
  // explore reply, Show-me, the hint): a 24-ply × 8s dive queued in front of it
  // made the explored move's reply wait minutes and wedged a worker restart
  // ("Stockfish initialization timed out after 45s"). The sacrifice verify and
  // the best-move refine run in the SAME loop behind the SAME open review and
  // were left on the singleton — the identical defect, two sites over.
  //
  // It is also the other half of PLAN #70. The singleton is the MULTI-thread
  // build (Threads up to 4, lazy SMP), whose search is nondeterministic by
  // construction, so no audit switch can make a verdict that passed through
  // it reproducible; the pool worker is single-thread, and under the
  // determinism flag clears its hash per position (see `analyzePosition`).
  //
  // Acquired once, lazily, on the first deep search; held through the
  // annotation loop; released in the `finally` below. The singleton remains
  // the fallback only when no worker can be had at all.
  let deepWorker: DedicatedWorker | null = null;
  let deepWorkerTried = false;
  const deepBudgetMs = reviewBudget(positionBudgetMs ?? REVIEW_POSITION_BUDGET_MS);
  const ensureDeepWorker = async (): Promise<DedicatedWorker | null> => {
    if (!deepWorkerTried) {
      deepWorkerTried = true;
      try { deepWorker = (await acquirePool(1))[0] ?? null; } catch { deepWorker = null; }
      deepWorker?.newGame();
    }
    return deepWorker;
  };
  const deepSearch = async (fen: string, depth: number): Promise<{ evaluation: number; bestMove: string; depth: number; pv: string[]; earlier?: { depth: number; moves: string[] } | null }> => {
    const w = await ensureDeepWorker();
    if (w) return w.analyzePosition(fen, depth, deepBudgetMs);
    const a = await stockfishEngine.analyzeWithBudget(fen, depth, deepBudgetMs);
    return { evaluation: a.evaluation, bestMove: a.bestMove, depth: a.depth, pv: a.topLines?.[0]?.moves?.slice(0, 8) ?? [], earlier: a.topLines?.[0]?.earlier ?? null };
  };
  // The played move and the best move scored in ONE search, on the same
  // worker the verdict was settled on (White-POV scores, MoveScorer contract).
  const deepScorer: MoveScorer = {
    async scoreMoves(fen, ucis, depth) {
      const w = await ensureDeepWorker();
      if (w) {
        const fan = await w.analyzeFan(fen, ucis.length, depth, deepBudgetMs, ucis);
        return fan.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves }));
      }
      const r = await stockfishEngine.analyzePosition(fen, depth, { searchmoves: ucis.join(' ') });
      return r.topLines.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves }));
    },
  };

  const annotations: MoveAnnotation[] = [];
  try {
    // The key-moment dive is gone (2026-10-13): a review reads EVERY position
    // at review depth first (`startReviewReads`) and grades with `readsOnly`,
    // so there is no draft curve left for a dive to correct.
    // A READ THAT DIED IS READ AGAIN, NEVER GRADED BLIND (2026-10-13). The
    // grader starts every move at 'good', so a position whose read-ahead
    // search died (a dead worker, the safety budget) graded its move "good"
    // with nothing behind it. Each unread position is read once more on this
    // review's own worker; one that still cannot be read is logged.
    if (opts.readsOnly) {
      let unread = 0;
      for (let i = skipBook; i < fens.length; i++) {
        if (evals[i] !== null) continue;
        try {
          const a = await deepSearch(fens[i], REVIEW_DEEP_DEPTH);
          evals[i] = a.evaluation;
          deep[i] = a.evaluation;
          depthAt[i] = a.depth;
          if (a.bestMove) deepBest[i] = a.bestMove;
          if (a.pv.length) { pvAt[i] = a.pv; earlierAt[i] = a.earlier?.moves?.length ? a.earlier.moves : null; }
          if (Number.isFinite(a.depth) && a.depth > 0) toStore.push({ fen: fens[i], evaluation: a.evaluation, depth: a.depth, bestMove: a.bestMove, pv: a.pv, earlier: a.earlier?.moves ?? null });
        } catch { unread += 1; }
      }
      if (unread > 0) {
        void logAppAudit({
          kind: 'review-reads-depth',
          category: 'subsystem',
          source: 'gameAnalysisService.analyzeGamePositions.reread',
          summary: `${unread} position(s) could not be read at review depth; their moves are graded without a read`,
        });
      }
    }

    for (let i = skipBook; i < fens.length; i++) {
      if (evals[i] !== null && depthAt[i] > 0) achievedDepth = Math.min(achievedDepth, depthAt[i]);
    }

    // PAIR-CONSISTENT grading (see the deep-dive note above).
    const bothDeep = (i: number): boolean => deep[i] !== null && deep[i + 1] !== null;
    const evalBeforeAt = (i: number): number | null => (bothDeep(i) ? deep[i] : evals[i]);
    const evalAfterAt = (i: number): number | null => (bothDeep(i) ? deep[i + 1] : evals[i + 1]);

    // BOOK-move exemption (David 2026-08-28): theory moves are never errors.
    // Theory is what MASTERS play (`leadingBookPlies`), so a transposition into
    // a known line is book — not only the exact move order of a named one.
    const bookPlies = leadingBookPlies(moves);
    for (let moveIdx = 0; moveIdx < moves.length; moveIdx++) {
      const isWhiteMove = moveIdx % 2 === 0;
      const color: 'white' | 'black' = isWhiteMove ? 'white' : 'black';
      const moveNumber = Math.floor(moveIdx / 2) + 1;

      const evalBefore = evalBeforeAt(moveIdx);
      const evalAfter = evalAfterAt(moveIdx);

      let classification: MoveClassification = 'good';
      let bestMove: string | null = null;
      // `refinedBestMoveEval` overrides `evalBefore` when a deeper analysis
      // succeeds for this mistake; otherwise we fall back to the shallow
      // pre-move eval (see annotation push below).
      let refinedBestMoveEval: number | null = null;
      // What the move cost, from ONE search (see the pricing pass below).
      let costCp: number | null = null;

      const moveIsBook = moveIdx < bookPlies;

      if (evalBefore !== null && evalAfter !== null) {
        // Clamp through capEval so a mate score can't inflate stored cpLoss
        // (see the matching note in the first annotation loop). RAW evals
        // still drive classifyCpLoss's mate/brilliant/blunder detection.
        const cpLoss = isWhiteMove
          ? capEval(evalBefore) - capEval(evalAfter)
          : capEval(evalAfter) - capEval(evalBefore);

        let graded = classifyCpLoss(cpLoss, evalBefore, evalAfter, isWhiteMove, moves[moveIdx]?.includes('#'), fens[moveIdx], moves[moveIdx]);

        // SOUND-SACRIFICE RESCUE (David 2026-09-14) — a material sac the mid-depth
        // eval read as a loss may be a brilliancy; re-search the resulting position
        // DEEP and re-grade before it becomes a verdict (and, downstream, a false
        // "weakness"). Gated on describeSacrifice inside the helper, so the deep
        // search runs only on actual sacrifices.
        if ((graded === 'inaccuracy' || graded === 'mistake' || graded === 'blunder') && evalBefore !== null) {
          const { soundSac, deepEvalAfterWhiteCp } = await verifySacrificeDeep({
            fenBefore: fens[moveIdx],
            san: moves[moveIdx],
            isWhiteMove,
            analyzeAfterWhiteCp: async (fa) => {
              try {
                return (await deepSearch(fa, SAC_VERIFY_DEPTH)).evaluation;
              } catch {
                return null;
              }
            },
          });
          if (soundSac && deepEvalAfterWhiteCp !== null) {
            const deepCpLoss = isWhiteMove
              ? capEval(evalBefore) - capEval(deepEvalAfterWhiteCp)
              : capEval(deepEvalAfterWhiteCp) - capEval(evalBefore);
            graded = classifyCpLoss(deepCpLoss, evalBefore, deepEvalAfterWhiteCp, isWhiteMove, moves[moveIdx]?.includes('#'), fens[moveIdx], moves[moveIdx]);
          }
        }

        // BOOK exemption — theory suppresses opening eval-noise but a genuine
        // blunder still surfaces even in a named line (see the first loop's note).
        if (moveIsBook && (graded === 'good' || graded === 'inaccuracy' || graded === 'mistake')) {
          classification = 'book';
        } else {
          classification = graded;
          if (cpLoss >= INACCURACY_CP && graded !== 'brilliant' && graded !== 'great' && graded !== 'good') {
            const reused = deepBest[moveIdx];
            if (reused) {
              // The dive already searched this exact position deep — the move it
              // found IS the refinement. Same engine, same depth the verdict was
              // settled at; a second search here bought nothing but wall-clock.
              const reusedSame = bestMoveEqualsPlayed(fens[moveIdx], moves[moveIdx], reused);
              bestMove = reusedSame ? null : reused;
              refinedBestMoveEval = evalBefore;
              // THE DEEP SEARCH PLAYED IT TOO — the shallow cost was noise, not
              // a mistake (review walk 2026-09-27: three plies said "that was an
              // inaccuracy" with no better move to name, because the deeper
              // engine's best WAS the move played).
              if (reusedSame) classification = 'good';
            } else try {
              const bestAnalysis = await deepSearch(fens[moveIdx], BEST_MOVE_DEPTH);
              bestMove = bestMoveEqualsPlayed(fens[moveIdx], moves[moveIdx], bestAnalysis.bestMove)
                ? null
                : bestAnalysis.bestMove;
              refinedBestMoveEval = bestAnalysis.evaluation;
              if (!!bestAnalysis.bestMove && bestMove === null) classification = 'good';
              if (Number.isFinite(bestAnalysis.depth) && bestAnalysis.depth > 0) {
                toStore.push({ fen: fens[moveIdx], evaluation: bestAnalysis.evaluation, depth: bestAnalysis.depth, bestMove: bestAnalysis.bestMove, pv: bestAnalysis.pv });
              }
            } catch {
              // Leave bestMove null + keep the shallow bestMoveEval below
            }
          }
          // ONE SEARCH PRICES THE MOVE (review walk oct3b, game 2 ply 11: "Qd3
          // … costing about 1.3 points — the stronger move was Qd1"; Qd1 and
          // Qd3 scored in one search sit 0.55 apart). The verdict above came
          // from a read of the position before the move minus a SEPARATE read
          // of the position after it — two trees, two horizons. Once the best
          // move is known, both moves are scored in the same search and the
          // grade and the cost are read off that one tree. Learn has priced
          // moves this way since walk oct3c (`moveScoresOneSearch`).
          const flaggedNow = classification === 'inaccuracy' || classification === 'mistake' || classification === 'blunder';
          const playedUci = flaggedNow && bestMove ? uciOfSan(fens[moveIdx], moves[moveIdx]) : null;
          if (playedUci && bestMove) {
            const one = await moveScoresOneSearch({
              fenBefore: fens[moveIdx],
              playedUci,
              fan: { topLines: [{ evaluation: 0, mate: null, moves: [bestMove] }] },
              scorer: deepScorer,
              // The depth the verdict was settled at — never BEST_MOVE_DEPTH,
              // which a phone cannot reach (it burns the whole budget). Two
              // moves only, so it is a fraction of a full search.
              depth: REVIEW_DEEP_DEPTH,
            }).catch(() => null);
            if (one) {
              costCp = one.costCp;
              refinedBestMoveEval = one.bestWhiteCp;
              const regraded = classifyCpLoss(one.costCp, one.bestWhiteCp, one.playedWhiteCp, isWhiteMove, moves[moveIdx]?.includes('#'), fens[moveIdx], moves[moveIdx]);
              if (regraded === 'inaccuracy' || regraded === 'mistake' || regraded === 'blunder') {
                classification = regraded;
              } else {
                // Inside one search the move held: it was not a fault.
                classification = 'good';
                bestMove = null;
              }
            } else {
              // No one-search price (it declines mate lines): when the refined
              // read of the position before is a MATE, grade against that, not
              // against the shallow centipawn read it replaced.
              const regraded = regradeAgainstMate(refinedBestMoveEval, evalAfter, isWhiteMove, fens[moveIdx], moves[moveIdx]);
              if (regraded === 'good') { classification = 'good'; bestMove = null; } else if (regraded) classification = regraded;
            }
          }
          // A MATE GIVEN UP IS CONFIRMED, NEVER READ OFF A HORIZON (clean-pass
          // review walk 2026-10-04, G1 36.Qb5+: graded a BLUNDER for missing
          // Qe4+'s mate in 8 — and Qb5+ mates in 10, a mate the depth-16 read
          // after the move simply did not reach). Only a move that really lets
          // the mate go is the blunder (David: "Keep it as a blunder in
          // review"); so before saying so, search the position after it deeper.
          if (classification === 'blunder' && fens[moveIdx + 1]
            && await mateKeptDeeper(fens[moveIdx + 1], refinedBestMoveEval ?? evalBefore, evalAfter, isWhiteMove, deepSearch)) {
            classification = 'good';
            bestMove = null;
            costCp = null;
          }
        }
      } else if (moveIsBook) {
        classification = 'book'; // theory move, evals unavailable — still not a mistake
      }

      // THE MOVES A PLAYER WEIGHS (`weighedMoves`): each non-book move of the
      // review gets one read per candidate a player weighs there, so Review
      // can say the natural move that fails, the move of the same worth and
      // which square the piece should not go to — both seats alike.
      const weighed = opts.readsOnly && opts.weigh && !moveIsBook && evalBefore !== null
        ? await weighedReads(fens[moveIdx], moves[moveIdx], ensureDeepWorker, deepBudgetMs)
        : null;
      // THE SWAPPED ORDERS (`orderReadsFor`): the follow-ups the weighing did
      // not read, each played first on this board.
      const orderReads = opts.readsOnly && opts.weigh && !moveIsBook && evalBefore !== null
        ? await orderReadsFor(fens[moveIdx], orderFollowUps(fens[moveIdx], moves[moveIdx], pvAt[moveIdx + 1] ?? null, moves[moveIdx + 2] ?? null, pvAt[moveIdx] ?? null, new Set((weighed?.reads ?? []).map((r) => r.moves[0]).filter((u): u is string => !!u))), weighed?.depth ?? null, ensureDeepWorker, deepBudgetMs)
        : null;
      let heardVerdict: HeardVerdict | undefined;
      // GREAT (G3) — the only good move, PROVEN by the runner-up: the student
      // played the read's best move, the game was still contested, and every
      // other move falls off the cliff (`ONLY_MOVE_CP`, the one criticality bar).
      // Only the review grades it: it costs one two-line search per such move,
      // remembered per position so a regrade never pays twice.
      if (opts.readsOnly && classification === 'good' && evalBefore !== null) {
        const best = deepBest[moveIdx];
        const moverCp = isWhiteMove ? evalBefore : -evalBefore;
        // A decided game is never an only-move decision; skip the search there.
        const moverWin = winPercent(moverCp);
        if (best && bestMoveEqualsPlayed(fens[moveIdx], moves[moveIdx], best) && moverWin > 10 && moverWin < 90) {
          const gap = await onlyMoveGapCp(fens[moveIdx], ensureDeepWorker, deepBudgetMs);
          // The one predicate Learn's "the only move that holds" reads too.
          if (gap !== null && provesOnlyMove(moverCp, moverCp - gap)) classification = 'great';
        }
      }

      // ONE VERDICT PER MOVE (David 2026-10-06): a stored grade decides; its
      // best move and cost fill in where this search found none. A move nobody
      // graded yet is stored now, so the next open says the same thing.
      {
        const stored = storedVerdicts.get(verdictKey(fens[moveIdx], moves[moveIdx]));
        // A review DRAFT verdict (below VERDICT_TRUST_DEPTH) decides nothing a
        // deeper read graded — it is replaced below instead (2026-10-13).
        const ownDepth = Math.min(depthAt[moveIdx] || 0, depthAt[moveIdx + 1] || 0) || null;
        // A grade the student HEARD live (Learn) came from a short read. The
        // review's own read at trusted depth decides, and the heard grade is
        // kept on the move so Review says the correction out loud (David
        // 2026-10-13: "explain, deeper reads" → "I like your suggestion").
        const deeperDecides = !!opts.readsOnly && !!stored && stored.source !== 'review'
          && (ownDepth ?? 0) >= VERDICT_TRUST_DEPTH;
        if (deeperDecides && stored && toVerdictLabel(classification) !== stored.label) heardVerdict = stored.label;
        const sv = !deeperDecides && stored && verdictOutranks(stored, ownDepth) ? stored : undefined;
        if (sv) {
          const next = applyVerdict(classification, sv, moveIsBook);
          // ONE READ PER POSITION (unity U4): the stored best move wins, so the
          // grade, its reason and its line all name the move the student heard
          // (the line below is dropped when it does not start with it).
          if (isFaultClass(next) && sv.bestUci) bestMove = sv.bestUci;
          if (next !== classification) {
            if (isFaultClass(next)) {
              if (sv.cpLoss !== null) costCp = sv.cpLoss;
            } else { bestMove = null; costCp = null; }
            classification = next;
          }
        } else if (classification !== 'book' && evalBefore !== null && evalAfter !== null) {
          verdictsToSave.push({ fenBefore: fens[moveIdx], san: moves[moveIdx], label: toVerdictLabel(classification), cpLoss: costCp, bestUci: bestMove, depth: ownDepth, source: 'review' });
        }
      }
      // Persist the engine lines at a flagged ply: the punishment after the
      // played move (the dive at fens[moveIdx+1]) and the continuation after the
      // best move (the dive at fens[moveIdx], minus its first move).
      const flaggedHere = classification === 'inaccuracy' || classification === 'mistake' || classification === 'blunder';
      const pvAfterPlayed = pvAt[moveIdx + 1] ?? [];
      const pvAtBefore = pvAt[moveIdx] ?? [];
      const pvAfterBest = bestMove && pvAtBefore[0] && bestMoveEqualsUci(fens[moveIdx], bestMove, pvAtBefore[0]) ? pvAtBefore.slice(1) : [];
      annotations.push({
        moveNumber,
        color,
        // THE QUIET SET-UP, read on EVERY move (the batch path's own field).
        quietSetUp: setUpPosed(fens[moveIdx], pvAtBefore),
        san: moves[moveIdx],
        // Centipawns, White POV — same contract as analyzeGameOnWorker.
        evaluation: evalAfter !== null ? evalAfter : null,
        bestMove,
        ...(heardVerdict ? { heardVerdict } : {}),
        // Deeper-depth value for refined mistakes; shallow `evalBefore`
        // otherwise. Both are cp/White-POV — same unit as `evaluation`.
        bestMoveEval: refinedBestMoveEval !== null ? refinedBestMoveEval
          : (evalBefore !== null ? evalBefore : null),
        classification,
        comment: null,
        ...(costCp !== null ? { costCp } : {}),
        ...(weighed ? { weighed } : {}),
        ...(orderReads ? { orderReads } : {}),
        // The DEPTH rides with the lines: the review narrates before its deep
        // dive lands, and a depth-12 line is not one a claim may rest on (clean-
        // pass walk 2026-10-04: "axb4 — it would win two pawns" off axb4 Ne7
        // Bxa4, where Black simply takes back on b4).
        ...(flaggedHere && (pvAfterPlayed.length || pvAfterBest.length) ? { pv: {
          afterPlayed: pvAfterPlayed, afterBest: pvAfterBest, depth: Math.min(depthAt[moveIdx] ?? 0, depthAt[moveIdx + 1] ?? 0),
          // Each line's free second read rides with it (`lineTrust`).
          ...(pvAfterPlayed.length && earlierAt[moveIdx + 1] ? { earlierPlayed: earlierAt[moveIdx + 1] as string[] } : {}),
          ...(pvAfterBest.length && earlierAt[moveIdx] ? { earlierBest: earlierAt[moveIdx] as string[] } : {}),
        } } : {}),
      });
    }
  } finally {
    if (deepWorker) releasePool([deepWorker]); // stay warm for the next review
  }

  if (toStore.length > 0) await storePositionEvals(toStore);
  for (const v of verdictsToSave) await saveVerdict(v);

  return {
    annotations,
    // The shallowest read this run graded from. A review graded from its
    // read-ahead claims review depth; the sweep claims only its draft, which is
    // what makes the next open read the game properly. A game where every
    // position threw measured nothing, so it claims nothing — 0 reads as stale.
    achievedDepth: Number.isFinite(achievedDepth) ? Math.min(achievedDepth, ANALYSIS_DEPTH) : 0,
    depthAt,
    bookPlies: skipBook,
  };
}

// ─── Public API ─────────────────────────────────────────────────────────────

/**
 * Analyze a single game and store the results. Returns existing annotations
 * if the game is already fully analyzed, otherwise runs Stockfish analysis.
 */
/** One analysis per game at a time. A review reopened while its background
 *  dive is still running used to start a SECOND dive for the same game (two
 *  full searches racing on the engine); the second caller now joins the first. */
const _singleGameInFlight = new Map<string, Promise<MoveAnnotation[] | null>>();

/**
 * THE RECORD HALF OF THE LOOP — one door, every analysis path (WO-LOOP-01,
 * 2026-09-20). Mistake puzzles, the misconception/fundamentals sweep, tactic
 * classification and (on a full-depth pass) bad-habit detection, for a game
 * whose annotations were just written.
 *
 * 🔒 WHY IT IS EXPORTED AND WHY `analyzeSingleGame` CALLS IT. This used to be a
 * closure inside `analyzeAllGames`, so only the BATCH path recorded anything.
 * The review page's first open runs `analyzeSingleGame`, which wrote the
 * annotations, stamped `fullyAnalyzed: true` — and stopped. The batch then
 * SKIPPED the game as already analysed. So a game a student first met in review
 * (the most common path) was never recorded into the student model: the coach
 * diagnosed the loose piece out loud and remembered nothing. Measured by
 * `audit-loop-closes-prod` on 2026-09-20: two real games opened in review, ZERO
 * `misconceptionTags` rows. Every recorder below guards its own game
 * (`hasMisconceptionsForGame`, the puzzle/tactic `sourceGameId` checks), so the
 * sweep-only pass and the deepening pass may both call this safely.
 */
export async function generateInsightsForGame(
  gameId: string,
  source: GameRecord['source'],
  annotations: MoveAnnotation[],
  opts: { habits?: boolean } = {},
): Promise<{ misconceptionsLogged: number }> {
  const profile = useAppStore.getState().activeProfile;
  const chessComUsername = profile?.preferences.chessComUsername;
  const lichessUsername = profile?.preferences.lichessUsername;
  const username = source === 'chesscom' ? chessComUsername
    : source === 'lichess' ? lichessUsername
      : undefined; // coach games infer the side from "Stockfish Bot"
  try { await generateMistakePuzzlesFromGame(gameId, username); } catch { /* continue */ }
  // Thinking-Errors bucket — the bulk faucet (was interactive-only, so a
  // freshly analyzed library never filled the tab). Deterministic + free now.
  let misconceptionsLogged = 0;
  try { misconceptionsLogged = (await autoAnalyzeGameMisconceptions(gameId, username)).logged; } catch { /* continue */ }
  try { await classifyTacticsFromGame(gameId, { force: true }); } catch { /* continue */ }
  if (opts.habits !== false && profile && annotations.length > 0) {
    try { await detectBadHabitsFromGame(annotations, profile); } catch { /* continue */ }
  }
  return { misconceptionsLogged };
}

export async function analyzeSingleGame(
  gameId: string,
  onProgress?: (phase: string) => void,
  opts: { background?: boolean } = {},
): Promise<MoveAnnotation[] | null> {
  const inFlight = _singleGameInFlight.get(gameId);
  if (inFlight) return inFlight;
  const run = analyzeSingleGameUncoalesced(gameId, onProgress, opts);
  _singleGameInFlight.set(gameId, run);
  try { return await run; } finally { _singleGameInFlight.delete(gameId); }
}

async function analyzeSingleGameUncoalesced(
  gameId: string,
  onProgress?: (phase: string) => void,
  opts: { background?: boolean } = {},
): Promise<MoveAnnotation[] | null> {
  const game = await db.games.get(gameId);
  if (!game) return null;

  // Already analyzed — return existing annotations
  if (!gameNeedsAnalysis(game)) {
    return game.annotations ?? null;
  }

  // 🔒 ONE GRADER FOR A SINGLE GAME (2026-10-13). This used to grade off the
  // sweep's draft curve and deepen only the plies that curve called swings —
  // so a draft decided both the grades AND which moves got a real look. It now
  // reads every position at review depth (the review's own read-ahead, run to
  // the end) and grades from those reads only. The batch is held off the engine
  // for the whole run (a counted hold — see holdBatchAnalysis).
  const releaseHold = holdBatchAnalysis();
  const reviewStartedAt = Date.now();
  try {
    const { fens } = replayPgnToFens(game.pgn);
    const reads = startReviewReads(fens, reviewPassFens(fens, game.studentSide), opts);
    const plies = Math.max(1, fens.length - 1);
    const unsubscribe = reads.onProgress((r) => {
      onProgress?.(`Analyzing move ${Math.max(0, Math.min(plies, r))} of ${plies}…`);
    });
    onProgress?.('Analyzing positions with Stockfish…');
    await reads.all;
    unsubscribe();
    const annotations = await finishReviewReads(gameId);
    if (!annotations) return null;
    const stamped = await db.games.get(gameId);
    void logAppAudit({
      kind: 'analysis-review-done',
      category: 'subsystem',
      source: 'gameAnalysisService.analyzeSingleGame',
      summary: `review of ${game.white} vs ${game.black} in ${((Date.now() - reviewStartedAt) / 1000).toFixed(1)}s — ${annotations.length} moves, depth=${stamped?.analysisDepth ?? 0}`,
    });
    return annotations;
  } finally {
    releaseHold();
  }
}

/**
 * Check if a game needs (re-)analysis. Uses the `fullyAnalyzed` flag
 * set by `analyzeAllGames` as the single source of truth. The old
 * heuristic (`annotations.length < moves.length / 2`) is kept as a
 * fallback for games imported before the flag existed — once the
 * flag is set, the heuristic is never consulted again.
 *
 * Also flags annotations produced before the `bestMoveEval` field
 * existed. Those records stored `evaluation` in pawn units (legacy
 * `/ 100` storage) — running the new cp-calibrated consumer math
 * against them would underreport every accuracy / swing by a factor
 * of 100. Re-running Stockfish normalises to centipawns and
 * populates `bestMoveEval` for the missed-tactic / missed-opportunity
 * surfaces. Master games and sample-seeded games already carry
 * pre-baked annotations in the correct unit, so they short-circuit
 * out of this branch via the earlier guards.
 */
export function gameNeedsAnalysis(
  game: GameRecord,
  opts: { depthUpgrade?: boolean } = {},
): boolean {
  // The depth-16 deepening is LAZY (David 2026-06-27: "Only new/opened
  // games"). A single-game open/import re-analyzes a depth-stale game
  // (`depthUpgrade` defaults true); the BACKGROUND batch sweeps pass
  // `depthUpgrade: false` so opening the depth bump does NOT re-crunch
  // every already-analyzed game (690 at once is the failure mode).
  const { depthUpgrade = true } = opts;
  if (game.isMasterGame) return false;
  if (!game.annotations || game.annotations.length === 0) return true;

  // Pre-`bestMoveEval` annotations are stale-unit (pawns) — re-analyze.
  // Hand-curated sample games carry the field; master games are gated
  // out above. Only real Stockfish-produced legacy records hit this.
  const first = game.annotations[0];
  if (first.bestMoveEval === undefined) return true;

  if (game.fullyAnalyzed === true) {
    // Re-analyze a fully-analyzed game whose eval curve was produced at a
    // shallower depth than we now use — the deeper search is the accuracy
    // fix. Records predating `analysisDepth` (depth 12) read as stale and
    // refresh once. (One-time per game; re-stamped on completion.) Gated
    // to the on-open path so the batch sweep never triggers it en masse.
    return depthUpgrade && (game.analysisDepth ?? 0) < REVIEW_REUSE_DEPTH;
  }

  // Legacy fallback for games imported before the fullyAnalyzed flag.
  const { moves } = replayPgnToFens(game.pgn);
  if (moves.length === 0) return false;
  return game.annotations.length < moves.length / 2;
}

/**
 * Count games that are missing or have incomplete annotations.
 */
export async function countGamesNeedingAnalysis(): Promise<number> {
  const games = await db.games
    .filter((g) => gameNeedsAnalysis(g, { depthUpgrade: false }))
    .count();
  return games;
}

/**
 * Analyze ONLY the N most-recent unanalyzed games, sequentially, on
 * the singleton engine. Used by the /coach/teach kickoff so the
 * lesson can start the moment the games the coach actually references
 * are ready — instead of waiting for hundreds of older games to
 * finish via `analyzeAllGames`'s 6-worker pool.
 *
 * `onProgress({ current, total, label })` fires once before each game
 * and once after the batch completes. Returns the count actually
 * analyzed (≤ n).
 */
export async function analyzeRecentGames(
  n: number,
  onProgress?: (p: { current: number; total: number; label: string }) => void,
): Promise<number> {
  const allGames = await waitingGameHeaders();

  if (allGames.length === 0) {
    onProgress?.({ current: 0, total: 0, label: 'No games to analyze.' });
    return 0;
  }

  // Home openings first (A2), then newest — see `pickAnalysisBatch`.
  const batch = await fullRecords((await pickAnalysisBatch(allGames, Math.max(0, n))).batch);
  let analyzed = 0;

  for (let i = 0; i < batch.length; i++) {
    const game = batch[i];
    onProgress?.({
      current: i + 1,
      total: batch.length,
      label: `Analyzing game ${i + 1} of ${batch.length}…`,
    });
    try {
      const result = await analyzeGamePositions(game, undefined, BATCH_SHALLOW_BUDGET_MS);
      if (result && result.annotations.length > 0) {
        await db.games.update(game.id, {
          annotations: result.annotations, fullyAnalyzed: true, analysisDepth: result.achievedDepth,
        });
        analyzed++;
      }
    } catch (err) {
      console.warn('[analyzeRecentGames] failed for', game.id, err);
    }
  }
  onProgress?.({ current: batch.length, total: batch.length, label: 'Ready.' });
  return analyzed;
}

/**
 * How many games a single batch invocation analyzes before stopping.
 *
 * David 2026-09-05: a full library (his was 831 games) never finished in one
 * run on the phone — it either ground for hours or got interrupted by an iOS
 * suspend before the end. We analyze in bounded PACKAGES of 5 newest-first (David 2026-10-18: "10 at a time instead of 50";
 * 2026-11-25: 5, after a new iPhone user's web view kept reloading mid-import)
 * and then STOP. Each analyzed game persists as it finishes and is filtered
 * out of the next `gameNeedsAnalysis` scan, so the next tap of the Analyze
 * Games button picks up the next package with no cursor to track. Bounded work,
 * visible completion, user-controlled cadence.
 */
export const ANALYSIS_PACKAGE_SIZE = 5;

/**
 * Batch-analyze up to ANALYSIS_PACKAGE_SIZE imported/played games that lack
 * annotations (newest-first). Spins up WORKER_POOL_SIZE dedicated Stockfish
 * workers, each analyzing a different game simultaneously for true parallel
 * throughput. Falls back to the singleton engine if worker creation fails.
 * After the package is analyzed, recomputes the weakness profile. Returns the
 * number of games actually analyzed in this package (≤ ANALYSIS_PACKAGE_SIZE).
 */
/**
 * Which games a batch runs, in what order (WO-HOME-OPENING-01 A2, David
 * 2026-09-22: "beautiful idea"). EVERY unanalysed game in the student's home
 * openings comes first — the package cap does not bind them, because "improve
 * the weaknesses within it" is empty until those games are analysed — then the
 * newest of the rest fill the package. Degrades to newest-first when the home
 * openings cannot be read (no profile, a cold record).
 */
/** Every game still waiting for analysis, as headers (`gameScan`): the plan
 *  and the picker read a few fields a game, never the whole library at once —
 *  the analyse button reads this on every mount, and holding every imported
 *  record to count them is what the web view was killed for (2026-11-26). */
function waitingGameHeaders(): Promise<GameHeader[]> {
  return scanGames((g) => (gameNeedsAnalysis(g, { depthUpgrade: false }) ? headerOf(g) : null));
}

/** The full records of a picked batch, in its order. */
async function fullRecords(headers: readonly GameHeader[]): Promise<GameRecord[]> {
  const rows = await db.games.bulkGet(headers.map((h) => h.id));
  return rows.filter((g): g is GameRecord => !!g);
}

export async function pickAnalysisBatch<T extends GameHeader>(
  candidates: readonly T[],
  packageSize: number,
): Promise<{ batch: T[]; homeCount: number; homeFamilies: string[] }> {
  let home: Awaited<ReturnType<typeof getHomeOpenings>> = { white: null, black: null };
  try { home = await getHomeOpenings(); } catch { /* cold: newest-first */ }
  const profile = useAppStore.getState().activeProfile ?? (await db.profiles.toCollection().first().catch(() => undefined)) ?? null;
  const identity = {
    profileName: profile?.name ?? null,
    chessComUsername: profile?.preferences.chessComUsername ?? null,
    lichessUsername: profile?.preferences.lichessUsername ?? null,
  };
  const ordered = orderGamesForAnalysis(candidates, identity, home);
  const fill = Math.max(0, packageSize - ordered.home.length);
  return {
    batch: [...ordered.home, ...ordered.rest.slice(0, fill)],
    homeCount: ordered.home.length,
    homeFamilies: [home.white?.family, home.black?.family].filter((f): f is string => typeof f === 'string'),
  };
}

type WorkedGame = NonNullable<Awaited<ReturnType<typeof analyzeGameOnWorker>>>;

/** What `drainGameQueue` needs from its caller — injected so the queue's
 *  failure handling is provable without real Workers (jsdom has none). */
interface DrainDeps<W> {
  shouldStop: () => boolean;
  waitWhilePaused: () => Promise<void>;
  respawn: (slot: number) => Promise<W>;
  analyze: (game: GameRecord, worker: W) => Promise<WorkedGame | null>;
  onGameStart: (game: GameRecord, completed: number) => void;
  onGameDone: (game: GameRecord, worked: WorkedGame, ms: number) => Promise<void>;
  onGameFailed: (game: GameRecord, err: unknown) => void;
  onWorkerLost: (game: GameRecord, respawned: boolean) => void;
}

/**
 * Run a package of games across a worker pool: each worker takes the next game
 * off ONE queue. A wedged worker is recycled (its game is left unanalysed so
 * the next sweep retries it); a worker whose respawn fails leaves the pool.
 * A game that throws anything else is reported and skipped — it never ends the
 * batch. Returns where the queue stopped: `nextIdx < games.length` with no stop
 * requested means every worker was lost, and the caller finishes the rest.
 */
async function drainGameQueue<W extends { destroy: () => void }>(
  games: readonly GameRecord[],
  workers: readonly W[],
  live: Set<W>,
  deps: DrainDeps<W>,
): Promise<{ nextIdx: number; completed: number; failed: number }> {
  let nextIdx = 0;
  let completed = 0;
  let failed = 0;
  const run = async (initial: W): Promise<void> => {
    let worker = initial;
    while (nextIdx < games.length && !deps.shouldStop()) {
      await deps.waitWhilePaused();
      if (deps.shouldStop()) break;
      const idx = nextIdx++;
      const game = games[idx];
      deps.onGameStart(game, completed);
      const startedAt = Date.now();
      try {
        const worked = await deps.analyze(game, worker);
        if (worked && worked.annotations.length > 0) await deps.onGameDone(game, worked, Date.now() - startedAt);
      } catch (e) {
        if (e instanceof WorkerWedgedError) {
          live.delete(worker);
          try { worker.destroy(); } catch { /* already dead */ }
          let respawned = false;
          try {
            worker = await deps.respawn(nextIdx);
            live.add(worker);
            respawned = true;
          } catch { /* dropped — the others carry the queue */ }
          deps.onWorkerLost(game, respawned);
          completed++;
          if (!respawned) return;
          continue;
        }
        failed++;
        deps.onGameFailed(game, e);
      }
      completed++;
    }
  };
  await Promise.all(workers.map((w) => run(w)));
  return { nextIdx, completed, failed };
}

/**
 * THE NEXT TAP, PLANNED (walk 2026-10-04 #15: "Analyze 50 of 937 games" started
 * a batch of 184). The button's label must read the batch the picker will
 * actually run — the home-opening games are not bound by the package cap (A2),
 * so the cap alone is not the batch. Same candidate filter and same picker as
 * `analyzeAllGames`, so the label and the run cannot disagree.
 */
export async function planAnalysisBatch(): Promise<{ waiting: number; batch: number; homeCount: number }> {
  const waiting = await waitingGameHeaders();
  if (waiting.length === 0) return { waiting: 0, batch: 0, homeCount: 0 };
  const picked = await pickAnalysisBatch(waiting, ANALYSIS_PACKAGE_SIZE);
  return { waiting: waiting.length, batch: picked.batch.length, homeCount: picked.homeCount };
}

/** The Analyze button's idle label, from the planned batch and the total
 *  waiting (PURE): "Analyze 184 of 937 games" when one tap will not clear
 *  everything, else "Analyze 12 games". */
export function analyzeLabel(verb: string, batch: number, waiting: number): string {
  if (batch > 0 && batch < waiting) return `${verb} ${batch} of ${waiting} games`;
  return `${verb} ${waiting} game${waiting === 1 ? '' : 's'}`.trim();
}

export async function analyzeAllGames(
  onProgress?: (progress: BatchAnalysisProgress) => void,
): Promise<number> {
  const allGames = await waitingGameHeaders();

  // THE HOME OPENINGS' GAMES FIRST — all of them — then newest, capped to one
  // package (A2). The remainder is left un-annotated and picked up by the next
  // invocation.
  const picked = await pickAnalysisBatch(allGames, ANALYSIS_PACKAGE_SIZE);
  const games = await fullRecords(picked.batch);
  void logAppAudit({
    kind: 'analysis-batch-ordered',
    category: 'subsystem',
    source: 'gameAnalysisService.analyzeAllGames',
    summary: `batch of ${games.length}: ${picked.homeCount} home-opening game(s) first (${picked.homeFamilies.join(' / ') || 'no home opening yet'}), then ${games.length - picked.homeCount} newest; ${allGames.length - games.length} left for the next run`,
    details: JSON.stringify({ total: allGames.length, batch: games.length, homeCount: picked.homeCount, homeFamilies: picked.homeFamilies, packageSize: ANALYSIS_PACKAGE_SIZE }),
  });

  if (games.length === 0) {
    await recomputeWeaknessFromGames();
    return 0;
  }

  // Listen for app going to background — iOS suspends workers, causing hangs
  _abortAnalysis = false;
  const handleVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      _abortAnalysis = true;
      console.log('[GameAnalysis] App backgrounded — aborting analysis');
    }
  };
  document.addEventListener('visibilitychange', handleVisibilityChange);

  // Try to spawn dedicated workers
  const workers: DedicatedWorker[] = [];
  // Every worker alive at the end goes back to the warm pool — including a
  // recycled replacement for one that wedged.
  const live = new Set<DedicatedWorker>();
  try {
    workers.push(...await acquirePool(WORKER_POOL_SIZE));
    workers.forEach((w) => live.add(w));
    console.log(`[GameAnalysis] ${workers.length} workers ready — analyzing ${games.length} games`);
  } catch {
    console.warn('[GameAnalysis] Worker pool failed, falling back to single engine');
    // AUDIT IT. This fallback was console-only, so when the asm pool timed out on
    // every iPhone (2026-09-05) the audit stream showed workers spawning and then
    // nothing — the single most important fact about the run was invisible. The
    // sequential singleton it falls to is slow (web asm) or wedges (native), so a
    // pool failure IS the "stuck at 1" symptom and must be self-identifying.
    void logAppAudit({
      kind: 'analysis-pool-fallback',
      category: 'subsystem',
      source: 'gameAnalysisService.analyzeAllGames',
      summary: `worker pool failed to spawn — falling back to the SEQUENTIAL singleton for ${games.length} games (this is the "stuck at 1" path)`,
    });
    workers.forEach((w) => w.destroy());
    workers.length = 0;
  }

  let analyzed = 0;
  let completed = 0;
  let failed = 0;
  let poolExhausted = false;
  const sweepStartedAt = Date.now();
  const analyzedGameIds: string[] = [];
  // A game that THROWS is skipped and named, never allowed to end the batch:
  // one rejection used to reject the whole Promise.all, the run "ended" with
  // a console line, and the other workers kept looping on a released pool.
  const reportGameFailed = (gameId: string, err: unknown, path: 'pool' | 'sequential'): void => {
    void logAppAudit({
      kind: 'analysis-game-failed',
      category: 'subsystem',
      source: 'gameAnalysisService.analyzeAllGames',
      summary: `game ${gameId} failed on the ${path} path and was skipped: ${err instanceof Error ? err.message : String(err)}`,
    });
  };

  // Per-game insight generation — runs INLINE as each game finishes analysis,
  // NOT batched at the very end. On a library with many games the end-of-run
  // batch rarely completes uninterrupted (iOS suspends the webview, the user
  // navigates away or locks the phone → `_abortAnalysis`), and the old batch
  // loop was gated behind `if (_abortAnalysis) break`, so it generated ZERO
  // puzzles even though dozens of games were already annotated — the empty
  // My Mistakes / Weaknesses bug despite a full game library (David 2026-06-06:
  // "many games imported… no errors to drill"). Generating per-game means every
  // analyzed game contributes its mistakes immediately and survives any
  // interruption. The username is needed so the mistake generator can tell
  // which side the student played in imported games (else 0 puzzles).
  // ONE DOOR for the insights (WO-LOOP-01, 2026-09-20): `generateInsightsForGame`
  // below — the review's `analyzeSingleGame` calls the same function now.

  try {
    // ONE sequential tail, shared by "the pool never spawned" and "the pool
    // spawned and every worker was then lost" — the remainder of the package
    // is still analysed, never silently dropped.
    const runSequential = async (from: number): Promise<void> => {
      for (let i = from; i < games.length && !_abortAnalysis; i++) {
        await waitWhilePaused(); // a review's single-game analysis owns the CPU
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- mutated by visibilitychange handler
        if (_abortAnalysis) break;
        const game = games[i];
        onProgress?.({
          currentGame: i + 1,
          totalGames: games.length,
          currentGameName: `${game.white} vs ${game.black}`,
          phase: 'analyzing',
        });
        try {
          const result = await analyzeGamePositions(game, undefined, BATCH_SHALLOW_BUDGET_MS);
          if (result && result.annotations.length > 0) {
            await db.games.update(game.id, {
              annotations: result.annotations, fullyAnalyzed: true, analysisDepth: result.achievedDepth,
            });
            analyzedGameIds.push(game.id);
            analyzed++;
            await generateInsightsForGame(game.id, game.source, result.annotations);
          }
        } catch (err) {
          failed++;
          reportGameFailed(game.id, err, 'sequential');
        }
        completed++;
      }
    };

    if (workers.length > 0) {
      const drained = await drainGameQueue(games, workers, live, {
        shouldStop: () => _abortAnalysis,
        waitWhilePaused,
        respawn: (slot) => spawnDedicatedWorker(slot),
        analyze: (game, worker) => analyzeGameOnWorker(game, worker),
        onGameStart: (game, done) => onProgress?.({
          currentGame: done + 1,
          totalGames: games.length,
          currentGameName: `${game.white} vs ${game.black}`,
          phase: 'analyzing',
        }),
        onGameDone: async (game, worked, ms) => {
          // Stamp what the search REACHED, not what it was asked for — the
          // same correction the review path got. A game analysed shallow on
          // a slow engine must stay re-analysable.
          await db.games.update(game.id, {
            annotations: worked.annotations, fullyAnalyzed: true, analysisDepth: worked.achievedDepth,
          });
          analyzedGameIds.push(game.id);
          analyzed++;
          // MEASURE the sweep (see GameAnalysisStats). One line per game.
          const st = worked.stats;
          void logAppAudit({
            kind: 'analysis-game-done',
            category: 'subsystem',
            source: 'gameAnalysisService.analyzeAllGames',
            summary: `game ${analyzed}/${games.length} in ${ms}ms — ${st.plies} plies (${st.searched} searched, ${st.fromCache} cached, ${st.skippedBook} book), ${st.refined} refined, depth=${worked.achievedDepth}`,
          });
          // Generate this game's mistakes NOW — don't wait for the whole
          // batch to finish (it often never does on a big library).
          await generateInsightsForGame(game.id, game.source, worked.annotations);
        },
        onGameFailed: (game, err) => reportGameFailed(game.id, err, 'pool'),
        onWorkerLost: (game, respawned) => {
          void logAppAudit({
            kind: 'analysis-worker-lost',
            category: 'subsystem',
            source: 'gameAnalysisService.analyzeAllGames',
            summary: `worker wedged on ${game.id} — ${respawned ? 'recycled' : 'respawn FAILED, worker dropped'}; ${live.size} live`,
          });
        },
      });
      completed += drained.completed;
      failed += drained.failed;
      // 🔒 THE SILENT PARTIAL END (walk 2026-10-04 #17: "the first Analyze tap
      // stalled at 5 games with no error; a second tap ran"). When a wedged
      // worker's respawn fails it leaves the pool; when the LAST one left, the
      // batch used to resolve as "finished" with the rest of the package never
      // started — the button re-enabled and only a second tap moved on. The
      // remainder now runs on the singleton, the same degrade the pool takes
      // when it cannot spawn at all.
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- mutated by visibilitychange handler
      if (drained.nextIdx < games.length && !_abortAnalysis) {
        poolExhausted = true;
        void logAppAudit({
          kind: 'analysis-pool-exhausted',
          category: 'subsystem',
          source: 'gameAnalysisService.analyzeAllGames',
          summary: `every pool worker was lost after ${drained.nextIdx}/${games.length} games — continuing the rest on the sequential singleton`,
        });
        await runSequential(drained.nextIdx);
      }
    } else {
      // Fallback: single engine, sequential
      await runSequential(0);
    }
  } finally {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    releasePool([...live]); // stay warm for the next package
    // Run-level summary. Emitted in `finally` ON PURPOSE so a sweep the user
    // STOPS is measured too — David stopped his 2026-09-05 run at 13 of 50, and
    // without this the run's own record simply ended mid-air.
    const sweepMs = Date.now() - sweepStartedAt;
    const stopped = _abortAnalysis || _userCancelled;
    void logAppAudit({
      kind: 'analysis-sweep-summary',
      category: 'subsystem',
      source: 'gameAnalysisService.analyzeAllGames',
      summary: `${stopped ? 'STOPPED' : completed < games.length ? 'ENDED SHORT' : 'finished'} after ${analyzed}/${games.length} games in ${(sweepMs / 1000).toFixed(1)}s`
        + (analyzed > 0 ? ` — ${(sweepMs / analyzed / 1000).toFixed(1)}s/game` : '')
        + ` (${workers.length} workers, ${WORKER_POOL_SIZE} configured)`
        + (failed > 0 ? `, ${failed} failed` : '')
        + (poolExhausted ? ', pool exhausted → sequential' : ''),
      details: JSON.stringify({ analyzed, completed, failed, batch: games.length, stopped, poolExhausted }),
    });
  }

  // 🔒 A RUN STOPPED BY BACKGROUNDING NEVER STARTS THE AGGREGATE READS (new App
  // Store user, 2026-11-25: five "Attempt to iterate a cursor that doesn't
  // exist" / "open a cursor … without an in-progress transaction"). The
  // `hidden` abort used to fall straight into `recomputeWeaknessFromGames` — an
  // eight-store read transaction started the instant iOS began suspending the
  // app. WebKit tears down the IndexedDB transactions of a suspended page, so
  // that read died on resume, every time (each error sat after an 8–12 minute
  // gap, beside the resume's OTA check). The resumed run (the resume handler in
  // `runBackgroundAnalysis`) ends in this same refresh, on a live page.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- mutated by visibilitychange handler
  if (_abortAnalysis && !_userCancelled) return analyzed;

  onProgress?.({
    currentGame: games.length,
    totalGames: games.length,
    currentGameName: '',
    phase: 'computing_weaknesses',
  });

  // Mistake puzzles / tactic classification / bad-habit detection already ran
  // INLINE per game as each finished analysis (see generateInsightsForGame
  // above) — so even a run interrupted partway through has produced puzzles for
  // every game it did analyze. Just refresh the aggregate weakness profile.
  await recomputeWeaknessFromGames();
  // Keep the per-FEN eval cache bounded (oldest-first) — cheap count, rare trim.
  void prunePositionEvalCache();

  onProgress?.({
    currentGame: games.length,
    totalGames: games.length,
    currentGameName: '',
    phase: 'done',
  });

  // THE NEWEST GAME'S REVIEW IS READY BEFORE IT IS TAPPED (2026-09-23). The
  // game a student reviews after an import is almost always the one they just
  // played, and its first open used to pay the whole narration prep. Build it
  // now, in the background, from the exact inputs the review page will ask
  // for, so that open is a cache hit. Lazy import: the builder reaches
  // coachFeatureService, which already imports this module.
  if (analyzedGameIds.length > 0 && !_abortAnalysis) {
    void (async () => {
      const analyzedSet = new Set(analyzedGameIds);
      const newest = games
        .filter((g) => analyzedSet.has(g.id))
        .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0];
      if (!newest) return;
      // FINISH THE ANALYSIS FIRST, THEN BUILD (David 2026-10-02: "three
      // analysis runs — once on import, once before review, and another before
      // review starts"). The batch is a shallow sweep, so this game still
      // needed its key-moment deep dive — which the review then ran on open,
      // rewriting the annotations the narration had just been built from. Run
      // the deep dive here (sweep plies come from the eval cache; it is
      // coalesced, so a review opened meanwhile joins this same run), then
      // build: the open finds nothing left to analyse and a cached narration.
      await prepareReview(newest.id, 'import-batch');
    })().catch(() => undefined);
  }

  return analyzed;
}

/** Get a game's review READY before it is opened: run the key-moment deep
 *  dive if the stored analysis is shallow, THEN build the narration — so the
 *  open finds nothing left to analyse and a cached narration that the deep
 *  dive will not invalidate. One door for every "a game just arrived" path
 *  (the import batch's newest game, a finished Play game). Coalesced with an
 *  open that starts meanwhile (`analyzeSingleGame` shares one run). */
// ─── THE REVIEW READ-AHEAD (2026-10-13) ─────────────────────────────────────
//
// 🔒 A REVIEW SPEAKS A MOVE ONLY FROM A REVIEW-DEPTH READ. The walk used to be
// built from the sweep's draft curve (200 ms a position — on the phone's asm
// engine a few plies deep, starved further by four batch workers) and the deep
// pass ran behind it and was "held for the next open". So the first, and often
// only, open a student hears graded 3.c3, 6...e6, 7.Be3 and 7...Nf6 as mistakes
// that each cost under 0.4 points (chesscom-1040709576), and the turning point
// it named came from the same draft.
//
// Now the review reads every position, in walk order, to REVIEW_DEEP_DEPTH — a
// DEPTH bound, not a clock, so one game gets one grade on every device — a few
// moves ahead of the walk, and the walk waits at the edge rather than speak a
// move it has not read. Each read is saved as it lands, so a re-open (or a
// review cut short) resumes where it stopped and grades identically.

/** A depth-bounded read still needs a ceiling so a wedged worker cannot stall
 *  the walk forever. It is a safety, not a budget: a phone reaches depth 16 in
 *  ~3-8 s, so this only ever fires on a dead worker. */
const REVIEW_READ_SAFETY_MS = 30_000;

export { REVIEW_READ_DEPTH, REVIEW_REUSE_DEPTH };

export interface ReviewReads {
  /** Highest ply-position index i with positions 0..i all read (-1: none). */
  readyThrough: () => number;
  /** Positions in the game (plies + 1). */
  total: number;
  /** Read from this index next — the student jumped ahead. */
  focus: (index: number) => void;
  /** Called with readyThrough every time it advances. Returns an unsubscribe. */
  onProgress: (cb: (readyThrough: number) => void) => () => void;
  /** Settles when every GAME position is read, or the reads were stopped. */
  done: Promise<void>;
  /** Settles when the extras (the student's pass reads) are read too. */
  all: Promise<void>;
  stop: () => void;
}

/** `extra` are positions read AFTER every game position (the student's pass
 *  reads — what a move stops, `reviewPassFens`): they never hold up the walk,
 *  `readyThrough` or `done`, and an unread one simply gives no intent. */
/** One read-ahead per game: a Review opened while the game's background
 *  reads still run JOINS them (2026-12-06) — a second run would read the same
 *  positions again and spawn more engines (a fresh asm worker is ~45 s on a
 *  phone). Keyed by the positions; gone once the run settles. */
const _readsRunning = new Map<string, { core: ReviewReads; refs: number; foreground: () => void }>();

/** `background`: the reads were started for a game nobody is looking at yet
 *  (a Learn game just ended). They pause between positions while a board is in
 *  play (`waitWhileBoardHeld`) and never borrow the singleton engine — the one
 *  a drill's move is judged on. A foreground caller joining them lifts both. */
export function startReviewReads(gameFens: readonly string[], extra: readonly string[] = [], opts: { background?: boolean } = {}): ReviewReads {
  const key = [...gameFens, '|', ...extra].join('\n');
  const running = _readsRunning.get(key);
  if (running) {
    running.refs += 1;
    if (!opts.background) running.foreground();
    let left = false;
    return { ...running.core, stop: () => { if (left) return; left = true; running.refs -= 1; if (running.refs <= 0) running.core.stop(); } };
  }
  let background = opts.background === true;
  const entry = { core: null as unknown as ReviewReads, refs: 1, foreground: () => { background = false; } };
  _readsRunning.set(key, entry);
  const core = readReviewPositions(gameFens, extra, () => background, () => { if (_readsRunning.get(key) === entry) _readsRunning.delete(key); });
  entry.core = core;
  let left = false;
  return { ...core, stop: () => { if (left) return; left = true; entry.refs -= 1; if (entry.refs <= 0) core.stop(); } };
}

function readReviewPositions(gameFens: readonly string[], extra: readonly string[], isBackground: () => boolean, settled: () => void): ReviewReads {
  const total = gameFens.length;
  const fens = [...gameFens, ...extra];
  const read: boolean[] = fens.map(() => false);
  const taken: boolean[] = fens.map(() => false);
  let cursor = 0;
  let stopped = false;
  let ready = -1;
  const listeners = new Set<(r: number) => void>();
  const advance = (): void => {
    let r = ready;
    while (r + 1 < total && read[r + 1]) r += 1;
    if (r === ready) return;
    ready = r;
    for (const cb of listeners) { try { cb(ready); } catch { /* a listener never stops the reads */ } }
  };
  const nextIndex = (): number => {
    for (let i = cursor; i < total; i++) if (!read[i] && !taken[i]) return i;
    for (let i = 0; i < cursor; i++) if (!read[i] && !taken[i]) return i;
    for (let i = total; i < fens.length; i++) if (!read[i] && !taken[i]) return i;
    return -1;
  };
  let finished = false;
  let resolveDone: () => void = () => undefined;
  const done = new Promise<void>((r) => { resolveDone = r; });
  const finish = (): void => { if (!finished) { finished = true; resolveDone(); } };
  let resolveAll: () => void = () => undefined;
  const all = new Promise<void>((r) => { resolveAll = r; });
  // The game's own positions are what `done` means; the extras run on after.
  const gameRead = (): boolean => read.slice(0, total).every(Boolean);
  void (async () => {
    // The read itself may already exist — this game opened before, or the
    // position is shared with another game — so the cache is asked first.
    const cachedHits = await lookupPositionEvals(fens, REVIEW_REUSE_DEPTH);
    cachedHits.forEach((_, i) => { read[i] = true; });
    advance();
    if (gameRead()) finish();
    if (read.every(Boolean) || stopped) { finish(); resolveAll(); settled(); return; }
    let workers: DedicatedWorker[] = [];
    try {
      workers = await acquirePool(Math.max(1, Math.min(WORKER_POOL_SIZE, total)));
    } catch { workers = []; }
    const readOne = async (i: number, w: DedicatedWorker | null): Promise<void> => {
      try {
        // Another run (a background prepare, a review open before) may have
        // read it since this one started: the cache is asked again first.
        const hit = await lookupPositionEvals([fens[i]], REVIEW_REUSE_DEPTH);
        if (hit.size > 0) { read[i] = true; advance(); if (gameRead()) finish(); return; }
        const a = w
          ? await w.analyzePosition(fens[i], REVIEW_DEEP_DEPTH, REVIEW_READ_SAFETY_MS)
          : await (async () => {
            const r = await stockfishEngine.analyzeWithBudget(fens[i], REVIEW_DEEP_DEPTH, REVIEW_READ_SAFETY_MS);
            return { evaluation: r.evaluation, bestMove: r.bestMove, depth: r.depth, pv: r.topLines?.[0]?.moves ?? [], earlier: r.topLines?.[0]?.earlier ?? null };
          })();
        if (Number.isFinite(a.depth) && a.depth > 0) {
          await storePositionEvals([{ fen: fens[i], evaluation: a.evaluation, depth: a.depth, bestMove: a.bestMove || null, pv: a.pv, earlier: a.earlier?.moves ?? null }]);
        }
      } catch { /* an unread position stays ungraded; the walk never invents it */ }
      read[i] = true;
      advance();
      if (gameRead()) finish();
    };
    const run = async (w: DedicatedWorker | null): Promise<void> => {
      w?.newGame();
      for (;;) {
        if (stopped) return;
        // In the background a board in play comes first: wait between
        // positions (the one in flight finishes — one search at most).
        if (isBackground()) { await waitWhileBoardHeld(); if (stopped) return; }
        const i = nextIndex();
        if (i < 0) return;
        taken[i] = true;
        await readOne(i, w);
      }
    };
    try {
      // No pool worker in the background: read nothing rather than take the
      // singleton a drill's move is judged on — the review reads on open.
      await Promise.all(workers.length > 0 ? workers.map((w) => run(w)) : isBackground() ? [] : [run(null)]);
    } finally {
      if (workers.length > 0) releasePool(workers);
      finish();
      resolveAll();
      settled();
    }
  })().catch(() => { finish(); resolveAll(); settled(); });
  return {
    readyThrough: () => ready,
    total,
    focus: (index: number) => { cursor = Math.max(0, Math.min(total - 1, index)); },
    onProgress: (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    done,
    all,
    stop: () => { stopped = true; },
  };
}

/** The game cut to its first `plies` moves, headers kept (a `[FEN]` start
 *  survives), so the review can grade the prefix its reads cover. */
function gamePrefix(game: GameRecord, plies: number): GameRecord {
  try {
    const c = new Chess();
    c.loadPgn(game.pgn);
    while (c.history().length > plies) c.undo();
    return { ...game, pgn: c.pgn() };
  } catch {
    return game;
  }
}

/** Grade the review's first `plies` moves from the read-ahead's reads only —
 *  never a draft (see `startReviewReads`). Null when the game cannot replay. */
export async function gradeReviewThrough(game: GameRecord, plies: number): Promise<MoveAnnotation[] | null> {
  await warmBookLine(replayPgnToFens(game.pgn).moves, 'review-grade');
  const result = await analyzeGamePositions(gamePrefix(game, plies), undefined, undefined, { readsOnly: true });
  return result?.annotations ?? null;
}

/** The read-ahead covered the whole game: grade it once more in full, store it
 *  as the game's analysis (one grade, read by every surface), and record what
 *  it found for the student's record — from the trusted reads, never the
 *  sweep's draft. */
const _finishInFlight = new Map<string, Promise<MoveAnnotation[] | null>>();

export function finishReviewReads(gameId: string): Promise<MoveAnnotation[] | null> {
  // ONE GRADE PER GAME: a Review opened on a game whose background prepare is
  // still running reaches the end of the same reads, and both ask for the
  // grade — it is graded and its record filed once (the 2026-10-20 rule: one
  // game's slips were filed 24 times).
  const running = _finishInFlight.get(gameId);
  if (running) return running;
  const run = (async () => {
    const game = await db.games.get(gameId);
    if (game?.fullyAnalyzed && (game.analysisDepth ?? 0) >= REVIEW_REUSE_DEPTH && game.annotations && game.annotations.length > 0) {
      return game.annotations;
    }
    return finishReviewReadsOnce(gameId);
  })();
  _finishInFlight.set(gameId, run);
  void run.finally(() => { _finishInFlight.delete(gameId); }).catch(() => undefined);
  return run;
}

async function finishReviewReadsOnce(gameId: string): Promise<MoveAnnotation[] | null> {
  const game = await db.games.get(gameId);
  if (!game) return null;
  await warmBookLine(replayPgnToFens(game.pgn).moves, 'review-grade');
  const result = await analyzeGamePositions(game, undefined, undefined, { readsOnly: true, weigh: true });
  if (!result) return null;
  await db.games.update(gameId, { annotations: result.annotations, fullyAnalyzed: true, analysisDepth: result.achievedDepth });
  // THE DEPTH EACH POSITION REACHED, observable (2026-10-13: the phone's
  // review graded from draft reads and nothing said how deep they were).
  const read = result.depthAt.slice(result.bookPlies).filter((d) => d > 0);
  const shallow = read.filter((d) => d < REVIEW_READ_DEPTH).length;
  void logAppAudit({
    kind: 'review-reads-depth',
    category: 'subsystem',
    source: 'gameAnalysisService.finishReviewReads',
    summary: `${read.length} positions read, ${shallow} below depth ${REVIEW_READ_DEPTH}, shallowest ${read.length ? Math.min(...read) : 0}`,
    details: JSON.stringify({ gameId, target: REVIEW_READ_DEPTH, shallow, depthAt: result.depthAt }),
  });
  void generateInsightsForGame(gameId, game.source, result.annotations, { habits: true })
    .catch((err: unknown) => logAppAudit({
      kind: 'stockfish-error',
      category: 'subsystem',
      source: 'gameAnalysisService.finishReviewReads',
      summary: `insight recording failed for ${gameId}: ${err instanceof Error ? err.message : String(err)}`,
    }));
  return result.annotations;
}

export async function prepareReview(gameId: string, reason: string, opts: { background?: boolean } = {}): Promise<void> {
  const fresh = await db.games.get(gameId);
  if (fresh && gameNeedsAnalysis(fresh)) await analyzeSingleGame(gameId, undefined, opts);
  const { prebuildReviewNarration } = await import('./reviewNarrationBuild');
  await prebuildReviewNarration(gameId, reason);
}

/**
 * Recompute the weakness profile and update the Zustand store.
 * Also updates Game ELO from the most recent imported game.
 */
async function recomputeWeaknessFromGames(): Promise<void> {
  const profile = useAppStore.getState().activeProfile;
  if (!profile) return;

  // NON-FATAL: the per-game mistake puzzles / tactic classifications already
  // persisted INLINE as each game finished (see generateInsightsForGame). This
  // is only the aggregate refresh at the tail of "Analyzing your games", so a
  // transient DB hiccup here must NOT sink the whole run — the analysis work is
  // already saved. A rejection escaping this used to crash the "Analyzing your
  // games" screen at the computing_weaknesses phase (David 2026-08-26, PostHog
  // "cursor that doesn't exist"). Root-fixed in computeWeaknessProfile (one
  // shared read transaction); this catch is the belt-and-suspenders.
  try {
    // Reads iOS cut off by suspending the app run again once it is back
    // (`idbResilience`) — the reported "aggregate weakness refresh failed".
    await retryAfterSuspension(() => updateEloFromImportedGames(profile));

    const weaknessProfile = await retryAfterSuspension(() => computeWeaknessProfile(profile));
    useAppStore.getState().setWeaknessProfile(weaknessProfile);

    const updatedProfile = await db.profiles.get(profile.id);
    if (updatedProfile) {
      useAppStore.getState().setActiveProfile(updatedProfile);
    }
  } catch (err) {
    void logAppAudit({
      kind: 'dexie-error',
      category: 'subsystem',
      source: 'gameAnalysisService.recomputeWeaknessFromGames',
      summary: 'aggregate weakness refresh failed (non-fatal — per-game analysis already saved)',
      details: err instanceof Error ? (err.stack ?? err.message) : String(err),
    });
  }
}

/**
 * Updates the player's Game ELO from their most recent imported game.
 * Looks at Lichess/Chess.com games to find the player's rating.
 */
async function updateEloFromImportedGames(profile: UserProfile): Promise<void> {
  const recentGames = await db.games
    .orderBy('date')
    .reverse()
    .limit(20)
    .toArray();

  const playerName = profile.name.toLowerCase();
  for (const game of recentGames) {
    if (game.source !== 'lichess' && game.source !== 'chesscom') continue;

    // Determine which side the player is on by matching name
    const isWhite = game.white.toLowerCase().includes(playerName)
      || playerName.includes(game.white.toLowerCase());
    const isBlack = game.black.toLowerCase().includes(playerName)
      || playerName.includes(game.black.toLowerCase());

    const playerElo = isWhite ? game.whiteElo : isBlack ? game.blackElo : null;
    if (playerElo && playerElo !== profile.currentRating) {
      await db.profiles.update(profile.id, { currentRating: playerElo });
      return;
    }
  }
}

// ─── Background Auto-Analysis ───────────────────────────────────────────────

let _backgroundRunning = false;

/**
 * Fire-and-forget: analyze all unanalyzed games in the background.
 * Safe to call multiple times — only one run at a time.
 * Called automatically after game imports.
 */
/** Who asked for a batch: the student's tap, or the app on its own (an
 *  import's post-processing). Required, so a new caller has to answer it —
 *  the crash-loop breaker holds only the automatic ones. */
export type AnalysisTrigger = 'user' | 'auto';

export function runBackgroundAnalysis(trigger: AnalysisTrigger): void {
  if (_backgroundRunning) return;
  if (trigger === 'auto') {
    // 🔒 THE CRASH-LOOP BREAKER (2026-11-25): a session that follows a killed
    // one starts no batch on its own — the batch is what was running when the
    // web view died, and every relaunch restarted it.
    void lastSessionWasKilled().then((killed) => {
      if (killed) {
        void logAppAudit({
          kind: 'crash-loop-breaker',
          category: 'subsystem',
          source: 'gameAnalysisService.runBackgroundAnalysis',
          summary: 'last session was killed — automatic batch analysis held for this session (a tap still runs it)',
        });
        return;
      }
      startBackgroundRun();
    }).catch(() => startBackgroundRun());
    return;
  }
  startBackgroundRun();
}

function startBackgroundRun(): void {
  if (_backgroundRunning) return;
  _backgroundRunning = true;
  // ONE HEAVY READER AT A TIME (2026-11-25): the batch re-reads every game it
  // analyses, so every backfill waits for the run to end.
  const releaseBackfills = holdBackfills();
  _userCancelled = false; // a fresh run clears any prior user cancel

  const store = useAppStore.getState();
  store.setBackgroundAnalysis(true, 'Starting analysis...');

  void analyzeAllGames((progress) => {
    const label = progress.phase === 'computing_weaknesses'
      ? 'Computing weaknesses...'
      : progress.phase === 'done'
        ? null
        : `${progress.currentGame}/${progress.totalGames} — ${progress.currentGameName}`;
    useAppStore.getState().setBackgroundAnalysis(true, label);
  })
    .catch((err: unknown) => {
      console.warn('[GameAnalysis] Background analysis failed:', err);
      // Never console-only: a run that dies here ends with the button
      // re-enabled and nothing on screen (walk 2026-10-04 #17).
      void logAppAudit({
        kind: 'analysis-run-failed',
        category: 'subsystem',
        source: 'gameAnalysisService.runBackgroundAnalysis',
        summary: `background analysis run failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    })
    .finally(() => {
      _backgroundRunning = false;
      releaseBackfills();
      useAppStore.getState().setBackgroundAnalysis(false, null);

      // If aborted due to backgrounding, auto-restart when app returns — but
      // NOT when the user explicitly cancelled (that must stay stopped).
      if (_abortAnalysis && !_userCancelled) {
        // App may already be visible again by the time we reach .finally()
        if (document.visibilityState === 'visible') {
          _abortAnalysis = false;
          // Defer to avoid synchronous re-entry
          setTimeout(() => startBackgroundRun(), 500);
        } else {
          const resumeHandler = (): void => {
            if (document.visibilityState === 'visible') {
              document.removeEventListener('visibilitychange', resumeHandler);
              _abortAnalysis = false;
              startBackgroundRun();
            }
          };
          document.addEventListener('visibilitychange', resumeHandler);
        }
      }
    });
}

/** Internals exposed for gating only.
 *
 *  `evaluateFensPooled` is the review's parallel eval curve and it cannot be
 *  reached from the public API in a test: jsdom has no `Worker`, so every
 *  existing test in `gameAnalysisService.test.ts` silently takes the sequential
 *  fallback. Its correctness — that the pool asks `resolveWorkerUrl` for the
 *  build rather than naming one, and that a work queue still returns each eval
 *  against the position it belongs to — is exactly what needs a gate.
 *  See `gameAnalysisPool.test.ts`. */
export const __testables = {
  evaluateFensPooled, drainGameQueue, POOL_SPAWN_TIMEOUT_MS, ASM_POOL_SPAWN_TIMEOUT_MS, WORKER_POOL_SIZE, resolveWorkerPoolSize,
  resetAnalysisPool, WARM_PING_TIMEOUT_MS, BATCH_SHALLOW_DEPTH, BATCH_SHALLOW_BUDGET_MS, BATCH_POSITION_BUDGET_MS,
  REVIEW_DEEP_DEPTH, REVIEW_POSITION_BUDGET_MS, BATCH_GRADE_FLOOR_CP,
  batchHolds: (): number => backgroundHolds(),
};
