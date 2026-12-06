import { Capacitor } from '@capacitor/core';
import { markForegroundActivity, waitForForegroundQuiet } from './foregroundActivity';
import { StockfishNative } from 'capacitor-stockfish-native';
import type { StockfishAnalysis, AnalysisLine } from '../types';
import { mateEvalFor, limitStrengthElo, REVIEW_REUSE_DEPTH } from './engineConstants';
import { stockfishCache } from './stockfishCache';
import { logAppAudit } from './appAuditor';
import { finishedBoardEval } from './finishedBoard';
import { ledgerAsk, ledgerStart, ledgerDone, type EngineLedgerEntry } from './engineLedger';
import { earlierLine } from './earlierLine';

/** The line count (MultiPV) the worker is set to at start and narrowed back
 *  to after every widened read. */
export const DEFAULT_MULTIPV = 3;

/** THE LINES MEASURED AGAINST THE ASK THEY ANSWER: each line short of
 *  `askedDepth` is marked `searchedShort`. Stamped where a read is handed out —
 *  a fresh search and a cache hit alike — so a deep read serving a shallower
 *  ask is not marked short, and a cut read is, whoever asked. */
export function stampAsked(analysis: StockfishAnalysis, askedDepth: number): StockfishAnalysis {
  return {
    ...analysis,
    topLines: analysis.topLines.map((l) => ({ ...l, searchedShort: (l.depth ?? analysis.depth) < askedDepth })),
  };
}

/** A finished board's analysis, read off the board (`finishedBoard`): exact,
 *  so it reports the depth asked for, and no move to search. `mateIn` stays
 *  null — "mate in 0" has no side, the signed evaluation carries it. */
function finishedAnalysis(fen: string, depth: number): StockfishAnalysis | null {
  const done = finishedBoardEval(fen);
  if (done === null) return null;
  return {
    bestMove: '(none)', evaluation: done, isMate: done !== 0, mateIn: null, depth,
    topLines: [], nodesPerSecond: 0, wdl: null, seldepth: null, nodes: null, timeMs: null, hashfull: null,
  };
}


type StockfishMessageHandler = (analysis: StockfishAnalysis) => void;
type StockfishStatus = 'idle' | 'loading' | 'ready' | 'error';
type StatusChangeHandler = (status: StockfishStatus, error?: string) => void;

export type AnalysisPriority = 'brain' | 'prefetch';

/** Surface error thrown when a `priority='prefetch'` analysis is
 *  dropped because a `priority='brain'` analysis is already in flight.
 *  Callers (the speculative-prefetch path) should catch and ignore. */
export class PrefetchDroppedError extends Error {
  constructor() {
    super('prefetch dropped: brain eval in flight');
    this.name = 'PrefetchDroppedError';
  }
}

/** The engine could not START (crash retries spent, or the init cooldown is
 *  running). Restarting it from a failed call only resets the cooldown and
 *  spins it harder (a respawn storm, Learn trace 2026-10-19) — callers give up
 *  for this call and let the cooldown run. */
/** A start the engine was reset out of (`destroy`, the app-resume reset, a
 *  forced restart): not a crash, so it never counts toward the crash budget. */
export class EngineResetError extends Error {
  constructor() {
    super('engine reset during start');
    this.name = 'EngineResetError';
  }
}

export class EngineUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineUnavailableError';
  }
}

/** A pending analysis set aside because a newer request took the engine.
 *  The worker is ALIVE — it was told to stop, not killed — so this is never a
 *  reason to restart it (Learn trace 2026-10-19: every question cancelled the
 *  coach's running read, and the budget path took the cancel for a dead
 *  worker and cold-restarted a healthy engine, ~10s and a hot phone each time).
 *  The message is kept: callers match it. */
export class AnalysisInterruptedError extends Error {
  /** True when work the student is waiting on (a hold, the coach's move) took
   *  the worker: a background read set aside this way is RUN AGAIN after it —
   *  never answered with the shallow depth it had reached (iOS engine reads
   *  2026-10-20: a cut search resolving shallow is how a re-priced record row
   *  would be stamped from depth 6). */
  readonly yielded: boolean;
  constructor(yielded = false) {
    super('Analysis interrupted by new request');
    this.name = 'AnalysisInterruptedError';
    this.yielded = yielded;
  }
}

/** How one read runs. `budgetMs` is sent to the engine as `movetime` — the
 *  engine's own clock, which starts when the search does, however long the
 *  read waited in line (the old JS timer started before the wait, so a queued
 *  900 ms read ran to the variant's 5 s clock, and its `stop()` landed on
 *  whatever search was running instead). */
export interface ReadControl {
  budgetMs?: number;
  /** A read its asker no longer wants (a board the game has left) is dropped
   *  before it reaches the worker. */
  signal?: AbortSignal;
  /** Internal: called when this read's `go` reaches the worker. */
  onGo?: () => void;
  /** Internal: a hold's own read runs through the hold. */
  bypassQuestionHold?: boolean;
  /** BACKGROUND WORK (a puzzle sweep): it never counts as the student using
   *  the app, it starts only once the screen in use has been quiet, and its
   *  search is time-bounded (`BACKGROUND_READ_BUDGET_MS`), so a surface's read
   *  waits behind at most one short background search. Review audit
   *  2026-10-21: the walk sat ~60 s at its first move behind the mistake-puzzle
   *  sweep's depth-18/22 searches, run on this engine at the walk's priority. */
  background?: boolean;
}

/** The longest one background search may hold the engine. */
const BACKGROUND_READ_BUDGET_MS = 4_000;

/** Is `uci`'s from-square occupied by a piece of the side to move in `fen`?
 *
 *  🔒 A READ NEVER TAKES ANOTHER POSITION'S LINES. The worker is one engine
 *  shared by every caller, and output carries no search id — a line is
 *  attributed to whichever read is open when it arrives. When a search on a
 *  board with the OTHER side to move streams into an open read, its scores are
 *  from that side's view but get flipped by this read's side to move: a Learn
 *  verdict said "Bc5 keeps you clearly on top" to a Black student with White
 *  +2.9 on the board (walk 2026-10-07). A principal line's first move, and a
 *  bestmove, must be a move of THIS board's side to move; one that is not
 *  belongs to some other search and is ignored. `(none)` (no legal move) and
 *  anything unparseable pass, so a real read is never refused. */
export function uciBelongsToSideToMove(fen: string, uci: string): boolean {
  const m = /^([a-h])([1-8])[a-h][1-8]/.exec(uci);
  if (!m) return true;
  const [board, turn] = fen.split(' ');
  const rows = board?.split('/');
  if (!rows || rows.length !== 8 || (turn !== 'w' && turn !== 'b')) return true;
  const row = rows[8 - Number(m[2])];
  let file = 0;
  const want = m[1].charCodeAt(0) - 97;
  for (const ch of row) {
    if (/\d/.test(ch)) { file += Number(ch); continue; }
    if (file === want) return turn === 'w' ? ch === ch.toUpperCase() : ch === ch.toLowerCase();
    file += 1;
  }
  return false; // an empty from-square: not a move on this board
}

interface PendingAnalysis {
  /** The board this read is OF — every line and the bestmove must be a move of
   *  its side to move (`uciBelongsToSideToMove`). */
  fen: string;
  /** Lines dropped because they belonged to another search — logged once. */
  foreign?: number;
  resolve: (analysis: StockfishAnalysis) => void;
  reject: (error: Error) => void;
  lines: Map<number, AnalysisLine>;
  /** The best line's exact PV at each depth it was printed — the free second
   *  read (`AnalysisLine.earlier`). */
  bestByDepth?: Map<number, string[]>;
  bestMove: string;
  depth: number;
  /** The depth this read was asked for (`go depth N`). */
  askedDepth: number;
  blackToMove: boolean;
  /** Search telemetry off the info lines — carried so the settled analysis can
   *  report how much work is behind its number. `nps` in particular was a
   *  declared field on the result that nothing ever populated. */
  nodes?: number;
  nps?: number;
  timeMs?: number;
  hashfull?: number;
  /** Caller's priority. Used by `analyzePosition`'s contention rules:
   *  brain calls preempt prefetch; prefetch is dropped when a brain
   *  eval is already in flight; brain-on-brain serializes via the
   *  brain mutex instead of cancelling. */
  priority: AnalysisPriority;
  /** FEN + requested depth, captured so the bestmove handler can
   *  populate the LRU cache once analysis completes. Skipped when
   *  the call carried per-analysis options (Skill Level, etc.). */
  cacheFen?: string;
  cacheDepth?: number;
  /** The MultiPV this search runs with, captured at dispatch: the width it
   *  is filed under (`stockfishCache` — a narrower read never answers a
   *  wider ask). */
  multiPv: number;
  /** Hard-timeout handle that recovers this analysis if the worker dies
   *  silently (no bestmove). Cleared when the analysis settles. */
  hardTimeout?: ReturnType<typeof setTimeout>;
  /** Wall-clock ms when this analysis was dispatched. Used by the asm/iOS
   *  liveness guard to bound how long a slow-but-alive worker may be
   *  nudged before it's force-recovered anyway. */
  startedAt?: number;
  /** A hold's own read (question, price, next board): never set aside. */
  held?: boolean;
  /** Set aside for work the student is waiting on: settles as a yielded
   *  interrupt (and is run again), never as an answer. */
  yielded?: boolean;
  /** A `stop` reached this search — its depth is not the engine's ceiling. */
  stopSent?: boolean;
  /** The search ran on the variant's own clock (no shorter caller budget). */
  onVariantClock?: boolean;
}

interface QueueEntry {
  fen: string;
  depth: number;
  resolve: (analysis: StockfishAnalysis) => void;
  reject: (error: Error) => void;
}

const INIT_TIMEOUT_MS = 45_000;
const STOCKFISH_MT_URL = '/stockfish/stockfish-18-lite.js';
const STOCKFISH_ST_URL = '/stockfish/stockfish-18-lite-single.js';
// Pure-asm.js Stockfish (Niklas Fiekas's build, the lila author) — NO WebAssembly,
// so it can't hit the `call_indirect to a signature that does not match` trap that
// kills stockfish-18-lite-single on iOS WebKit (192 crashes in PostHog, David
// 2026-06-21). asm.js is plain JS: slower than WASM but bulletproof on iOS Safari,
// needs no SharedArrayBuffer, and speaks standard UCI (incl. Skill Level) so the
// rating-matched difficulty still works. iOS ONLY — desktop keeps multi-thread,
// Android keeps the WASM single build (Chromium has no call_indirect bug).
const STOCKFISH_IOS_ASM_URL = '/stockfish/stockfish-asm.js';
// NOTE (David 2026-06-15): the lila/sf16-7 module-worker path was REMOVED from
// routing — it needs SharedArrayBuffer (7+ SAB/pthread refs) which iOS
// Capacitor lacks, so it hung 45s on init. iOS now uses the SAB-free
// single build (STOCKFISH_ST_URL). The lila-bridge.worker.js + sf16-7 assets
// remain on disk (orphaned) pending a decision on a true single-threaded
// engine if the single build's iOS-26 `call_indirect` issue resurfaces.
const MAX_CRASH_RETRIES = 3;
/** How long to wait after spawning the multi-threaded worker before
 *  declaring it broken. The bundle hangs / throws inside pthread
 *  spawn very quickly when the host environment can't actually run
 *  it, so 5s is enough to catch real failures while still allowing
 *  slow first-load WASM compilation to finish. */
const MT_EARLY_FAILURE_WINDOW_MS = 5_000;
/** How long to wait for the native iOS Stockfish plugin to reach `uciok`
 *  before declaring it dead and demoting to the bulletproof asm.js build.
 *  ROOT CAUSE (PostHog 2026-07-24, iOS 18.7 TestFlight, ~real testers): the
 *  `ios-native` variant had NO early-failure timer (only `multi` did), so a
 *  plugin that registers as available but hangs SILENTLY — never emits `uciok`,
 *  never fires `onerror` ("worker never signaled") — waited the full 45s
 *  INIT_TIMEOUT_MS, which rejected WITHOUT setting `_nativeFallbackAttempted`,
 *  so the next initialize() re-picked `ios-native` → another 45s freeze. The
 *  tester was left engine-less, thrashing 45s per attempt (dead eval bar on
 *  /coach + /weaknesses). A working native ARM engine signals `uciok` in well
 *  under a second, so 8s is generous; a silent hang fails fast → asm. */
const NATIVE_EARLY_FAILURE_WINDOW_MS = 8_000;
/** How long a single-thread WASM worker may stay COMPLETELY silent after spawn
 *  before it is replaced once (see the `single` branch in `tryStart`). The
 *  lite-single build answers `uciok` in well under a few seconds on any host
 *  that can run it; 15s of zero messages is a dead worker, not a slow one. */
const SINGLE_SILENT_RETRY_MS = 15_000;

export type StockfishVariant = 'multi' | 'single' | 'lila' | 'asm' | 'ios-native';

export interface ResolvedWorker {
  url: string;
  variant: StockfishVariant;
  reason: string;
  /** WO-STOCKFISH-SWAP — `lila` variant uses a module worker; the
   *  others use classic workers. Caller passes this through to
   *  `new Worker(url, { type })`. */
  workerType?: 'module' | 'classic';
}

/** WO-STOCKFISH-SWAP — iOS Safari User-Agent detection. The
 *  `stockfish-18-lite` bundles (multi AND single) crash with
 *  `RuntimeError: call_indirect to a signature that does not match`
 *  on iOS Safari 26+ (audit cycle 6 confirmed across 10+ findings).
 *  iOS Safari is detected by UA tokens that don't match other
 *  WebKit-based engines (Chrome on iOS lies and reports Safari, but
 *  ALSO has CriOS / FxiOS / EdgiOS in the UA — exclude those).
 *  When detected, route to lila-stockfish-web's sf16-7 instead.
 *  Capacitor on iOS reports user agent containing "iPhone" /
 *  "iPad" too — same crash applies; same path applies. */
export function isIosSafari(): boolean {
  // Capacitor native iOS is AUTHORITATIVE and UA-independent — check it first.
  // The WKWebView intermittently reports the FROZEN desktop-Safari UA
  // ("Macintosh; Intel Mac OS X 10_15_7", maxTouchPoints 0), which slips past
  // the UA heuristic below and wrongly routes the native app to a WASM
  // Stockfish build the WebView can't execute — producing the WASM traps
  // (`call_indirect to a signature that does not match` / `Unreachable code
  // should not be executed` / `Invalid opcode 0xfd`) that dominate PostHog,
  // ALL from `capacitor://` iOS. `getPlatform() === 'ios'` is 100% reliable in
  // the native app (returns 'web' in browsers), so mobile-web iOS Safari still
  // falls through to the UA sniffing below. This pins every native-iOS WebView
  // to the asm.js build regardless of the UA it spoofs.
  try {
    if (Capacitor.getPlatform() === 'ios') return true;
  } catch {
    /* not a Capacitor context — fall through to UA detection */
  }
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent ?? '';
  // iPad Safari masquerades as Mac on iPadOS 13+ — also check
  // maxTouchPoints to catch that.
  const looksIos =
    /iPhone|iPad|iPod/.test(ua) ||
    (/Macintosh/.test(ua) &&
      typeof navigator.maxTouchPoints === 'number' &&
      navigator.maxTouchPoints > 1);
  if (!looksIos) return false;
  // Exclude Chrome, Firefox, Edge on iOS — they don't have the WASM
  // crash and shouldn't take the lila path. They all still hit
  // `Mozilla/5.0 ... Safari/...` but inject their own token.
  return !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

/** WASM SIMD capability probe (wasm-feature-detect's canonical module — it uses
 *  the exact `0xfd` SIMD opcode family that appears in the crash). The shipped
 *  `stockfish-18-lite{,-single}.wasm` builds are SIMD-enabled, so on an engine
 *  WITHOUT WASM SIMD they fail to compile ("Invalid opcode 0xfd (enable with
 *  --experimental-wasm-simd)") or trap at runtime ("Unreachable code should not
 *  be executed") — the ~390 PostHog Stockfish crashes. Detect the capability up
 *  front so a SIMD-incapable engine is routed to the bulletproof asm.js build
 *  BEFORE the WASM crashes, instead of the crash-then-retry fallback. Cached —
 *  SIMD support is a static per-engine capability. */
let _wasmSimd: boolean | null = null;
export function wasmSimdSupported(): boolean {
  if (_wasmSimd !== null) return _wasmSimd;
  try {
    _wasmSimd =
      typeof WebAssembly === 'object' &&
      typeof WebAssembly.validate === 'function' &&
      WebAssembly.validate(
        new Uint8Array([
          0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0,
          10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
        ]),
      );
  } catch {
    _wasmSimd = false;
  }
  return _wasmSimd;
}

/**
 * @param opts.singleThread — the caller runs ONE search per worker (the analysis
 *   pool: `Threads` is never raised there), so the multi-thread build buys it
 *   nothing and costs it a SharedArrayBuffer heap plus pthread workers per
 *   engine. Prod census 2026-09-07: three idle warm pool engines on a reopened
 *   review sat behind 78–101 `stockfish-18-lite.wasm,worker` targets while the
 *   walk crawled. The single-thread WASM build spawns no pthreads at all. iOS /
 *   no-SIMD branches are untouched — they never resolve to multi.
 */
export function resolveWorkerUrl(opts: { singleThread?: boolean } = {}): ResolvedWorker {
  if (typeof window === 'undefined') {
    // Default to the BULLETPROOF asm.js build, never the SIMD WASM single build.
    // This branch can't sniff the platform (no `window`), and the single build is
    // the one that `call_indirect`-traps on iOS WebKit — so guessing it here is
    // guessing the one build that can hard-crash. asm.js runs everywhere; a
    // slower working engine beats a crashing one (the same principle the iOS and
    // no-SIMD branches below already apply).
    return { url: STOCKFISH_IOS_ASM_URL, variant: 'asm', reason: 'no-window — asm.js (never guess the WASM single build)', workerType: 'classic' };
  }
  const isolated =
    (window as { crossOriginIsolated?: boolean }).crossOriginIsolated === true;
  const sabAvailable = typeof SharedArrayBuffer !== 'undefined';
  // iOS ALWAYS uses the asm.js build — NEVER multi, even with SharedArrayBuffer.
  // "Option A" (David 2026-06-21) bet that once the native COOP/COEP patch made
  // the iOS WebView cross-origin-isolated, iPhone could run the same threaded
  // `multi` build as desktop. Production disproved it: with SAB now present on
  // iOS, the picker chose `multi` and the threaded WASM heap OOMs on iPhone
  // memory limits — 100% of the Stockfish crashes in PostHog over the last 7
  // days were iOS, "RangeError: Out of memory" on multi → crash cascade (David
  // 2026-06-28). So the iOS check goes FIRST and short-circuits to asm: it's the
  // bulletproof build (plain JS, no SAB, no `call_indirect` trap that kills the
  // WASM single build on WebKit, no threaded-heap OOM). Slower than WASM, but a
  // working engine beats a crashing one. Desktop/Android keep `multi`.
  if (isIosSafari()) {
    return {
      url: STOCKFISH_IOS_ASM_URL,
      variant: 'asm',
      reason: 'iOS — asm.js build (multi OOMs the iPhone heap; the WASM single build call_indirect-traps on WebKit)',
      workerType: 'classic',
    };
  }
  // No WASM SIMD → the SIMD-enabled WASM builds (multi AND single) can't run
  // here: they fail to compile ("Invalid opcode 0xfd") or trap at runtime
  // ("Unreachable code should not be executed"). Route to the SIMD-free asm.js
  // build PROACTIVELY — a working engine beats a crashing one (root fix for the
  // ~390 PostHog Stockfish WASM crashes; the old code only fell to asm AFTER a
  // crash, and the single build has no crash-retry to asm).
  if (!wasmSimdSupported()) {
    return {
      url: STOCKFISH_IOS_ASM_URL,
      variant: 'asm',
      reason: 'no WASM SIMD — asm.js build (the SIMD-enabled WASM builds crash on this engine)',
      workerType: 'classic',
    };
  }
  // Non-iOS with cross-origin isolation + SAB → the fast multi-threaded build.
  if (isolated && sabAvailable) {
    if (opts.singleThread) {
      return {
        url: STOCKFISH_ST_URL,
        variant: 'single',
        reason: 'one search per worker — single-thread build, no pthread workers (pool)',
        workerType: 'classic',
      };
    }
    return {
      url: STOCKFISH_MT_URL,
      variant: 'multi',
      reason: 'crossOriginIsolated + SharedArrayBuffer available (non-iOS)',
      workerType: 'classic',
    };
  }
  return {
    url: STOCKFISH_ST_URL,
    variant: 'single',
    reason: `multi-thread requirements not met (crossOriginIsolated=${isolated}, SharedArrayBuffer=${sabAvailable})`,
    workerType: 'classic',
  };
}

/** Phase 8 — Stockfish crash hygiene constants. */
/** Delay between `worker.terminate()` and the single-thread fallback
 *  spawn, in milliseconds. `terminate()` is synchronous but the
 *  browser's WASM page reclamation is async; spawning the fallback
 *  immediately can OOM because the multi-thread heap hasn't been
 *  freed yet. 100ms is enough on Chrome 120 in the wild (audit cycle
 *  dbaee3b confirmed the OOM came ~95ms after the multi crash). */
const WASM_RECLAIM_DELAY_MS = 100;
/** Backoff delay before retrying a single-thread spawn that OOM'd.
 *  Most WASM OOMs are transient memory pressure that recovers
 *  within a second; one retry after this delay clears the majority
 *  of cases without making the user wait too long if the retry
 *  also fails. */
const SINGLE_THREAD_RETRY_DELAY_MS = 500;
/** How long after the FIRST worker error we keep coalescing further
 *  errors into the same audit-log entry. A crashing multi-thread
 *  bundle emits 60+ ErrorEvents in ~100ms; we want one summary log,
 *  not 60 IndexedDB writes blocking the main thread. */
const WORKER_ERROR_DEDUP_WINDOW_MS = 500;
/** Watchdog: if an analysis sends `go` but no `bestmove` arrives within
 *  this window, emit a `stockfish-analysis-stalled` audit. This is the
 *  signal that screens a dead eval bar (esp. the iOS lila/sf16-7 bridge
 *  failing silently) to the audit stream / PostHog — David 2026-06-15.
 *  Generous so a slow deep search on single-thread/lila never false-fires;
 *  a truly stuck engine never returns at all. Audit-only — does not alter
 *  the resolve/reject flow (callers own their own timeouts). */
const ANALYSIS_STALL_MS = 12_000;
/** Per-variant SEARCH TIME BUDGET appended to every depth search as
 *  `go depth N movetime B` — UCI runs both limits and stops at whichever is
 *  reached first (empirically verified on the exact shipped asm build,
 *  2026-07-11: `go depth 99 movetime 1500` → bestmove in 1537ms at depth 13).
 *
 *  ROOT CAUSE this exists (PostHog 2026-07-06→11, ~35 stall events): on the
 *  single-threaded variants the search runs synchronously inside the
 *  worker's event loop, so an unbounded `go depth 18` can run 30s+ AND the
 *  `stop` command sits unprocessed in the message queue — that is the
 *  literal "budget grace exceeded (engine not responding to stop)" event.
 *  `movetime` is enforced INSIDE the engine's search loop (no event loop
 *  needed), so it bounds latency where `stop` cannot. A budget'd search
 *  returns the best line found so far — bounded-shallow beats timeout-
 *  nothing; the result's `depth` field reports the depth actually reached
 *  (the info-line parser already tracks it).
 *
 *  Fast variants keep pure depth (undefined budget): they honor `stop`,
 *  finish depth 18 in well under a second, and capping them would only
 *  cost analysis quality. The stall watchdog + hard-timeout recovery stay
 *  untouched as the safety net — with the budget they should ~never fire.
 *
 *  🔒 asm IS 2 s, NOT 5 s (iOS engine reads, 2026-10-20). Measured on the asm
 *  build run as plain JavaScript (JavaScriptCore does not compile asm.js the
 *  way V8 does), MultiPV 3, a middlegame board: 800 ms → depth 9, 1.2 s → 11,
 *  2 s → 12, 5 s → 14. The app asks for 12-14, so on this engine every read
 *  ran to the clock — and at 5 s a read, the eight reads of a Learn turn were
 *  40 s of work for a 5-8 s turn: the queue outgrew every turn (worker busy
 *  93% of a 15-move game, reads waiting a median 23 s), the read of the
 *  student's next board never landed before they moved (1 of 15 moves graded)
 *  and the coach's move timed out behind it. A read that ends on this clock is
 *  the deepest this engine reads at once, and answers any later ask of that
 *  board (`onVariantClock`), so the board is read once, not once per caller. */
const SEARCH_BUDGET_MS: Partial<Record<StockfishVariant, number>> = {
  asm: 2_000,
  single: 8_000,
};
/** Hard recovery timeout for a single analysis. The 12s stall above is
 *  audit-ONLY (it logs a dead eval bar but never settles the promise),
 *  which is exactly how the coach froze: `analyzeWithBudget`'s 300ms
 *  budget calls `stop()`, but `stop()` is a no-op on a worker iOS killed
 *  while backgrounded / that crashed mid-search without firing `onerror`,
 *  so the underlying analyze promise NEVER settles and every awaiting
 *  caller (the grounded coach answer) hangs forever (David 2026-06-16).
 *  When this fires, `recoverStuckAnalysis` REJECTS the caller and resets
 *  the dead worker so the next analyze respawns a fresh one. Generous so
 *  a legit deep single-thread search never gets killed mid-flight; a
 *  truly dead worker is the only thing that reaches it. */
const ANALYSIS_HARD_TIMEOUT_MS = 30_000;
/** Grace window AFTER the brain budget's `stop()` before we give up on a
 *  live bestmove and recover. On a healthy engine `stop()` yields a
 *  bestmove in a few ms; if nothing comes back within the grace the
 *  worker is dead, so recover FAST (don't make the coach wait the full
 *  30s engine-level backstop) — reject → the brain serves its grounded
 *  "I can't verify" fallback instead of freezing. */
const ANALYSIS_BUDGET_GRACE_MS = 2_000;
/** How long the coach's move search waits for an open read before it takes
 *  the worker anyway. Stockfish already made it wait for a running search; this
 *  makes the wait explicit and bounded, and the foreign-line filter covers the
 *  rare overrun. */
const EXCLUSIVE_WAIT_MS = 8_000;
/** How long a worker has to answer `isready` before it is judged dead. Every
 *  build answers it mid-search (asm polls its input: measured ~0.3-0.7 s), so a
 *  worker that answers is alive — slow or busy, never a reason to restart it. */
const PING_TIMEOUT_MS = 3_000;
/** How many times a background read set aside for priority work runs again
 *  before it gives up as interrupted. */
const MAX_YIELD_RERUNS = 3;
/** asm/iOS liveness window. The asm.js build is SLOW and slow to honor
 *  `stop` on iOS WebKit, but it streams `info` lines throughout a search —
 *  so a worker that emitted ANY message within this window is ALIVE, just
 *  slow, and must NOT be torn down (tearing it down forces a 45s cold
 *  re-parse of the 1.58MB asm bundle → the init-timeout thrash cascade,
 *  David 2026-07-05 PostHog). A truly dead / iOS-background-killed worker
 *  emits nothing, so it stays past this window and is still recovered
 *  (the June freeze fix is preserved). asm variant ONLY — other variants
 *  keep the original teardown-on-grace behavior untouched. */
const ASM_WORKER_LIVENESS_MS = 4_000;
/** Absolute ceiling from analysis dispatch after which an asm worker is
 *  force-recovered EVEN IF still emitting — bounds the worst case (an
 *  engine ignoring `stop` and streaming forever) so the liveness guard
 *  can never hang a caller indefinitely. */
const ASM_RECOVER_CEILING_MS = 15_000;
/** localStorage key for the persisted "multi-thread is broken on
 *  this host" flag. Per audit cycle ccd0057: multi-thread crashes
 *  reliably on David's machine. Without persistence, every new
 *  session re-probes multi-thread → crashes → falls back, wasting
 *  ~2 s of init on every page load. With the flag persisted, we
 *  skip multi entirely after the first failure on a given device. */
const MULTI_FALLBACK_LS_KEY = 'sfx.multi-fallback-attempted.v1';

/** How long a runtime multi-thread failure keeps a device on the single-thread
 *  engine before multi is tried again.
 *
 *  David 2026-08-01, from a prod audit showing `sticky fallback (multi
 *  previously failed at runtime)`: the flag was written once and read forever,
 *  so a SINGLE transient crash retired the fast engine on that device
 *  permanently. That matters because capability is already checked upstream —
 *  `resolveWorkerUrl` only picks multi when crossOriginIsolated and
 *  SharedArrayBuffer are both present — so what lands here is a CRASH or an OOM
 *  under momentary memory pressure, which is exactly the kind of fault that
 *  clears on its own. Everything engine-backed pays for that: Hint, the delta
 *  asides, the punish play-out.
 *
 *  A day is the balance. A genuinely broken host fails again on the next probe
 *  and re-sticks, costing ~2s of init once per day; a device that hit a bad
 *  moment gets its fast engine back. */
const MULTI_FALLBACK_TTL_MS = 24 * 60 * 60 * 1000;

function readPersistedMultiFallback(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    const raw = localStorage.getItem(MULTI_FALLBACK_LS_KEY);
    if (!raw) return false;
    // Legacy '1' entries carry no timestamp. Treat them as EXPIRED rather than
    // permanent — they are the devices this bug already stranded, and the whole
    // point is to give them multi back.
    if (raw === '1') {
      localStorage.removeItem(MULTI_FALLBACK_LS_KEY);
      return false;
    }
    const at = Number(raw);
    if (!Number.isFinite(at)) return false;
    if (Date.now() - at > MULTI_FALLBACK_TTL_MS) {
      localStorage.removeItem(MULTI_FALLBACK_LS_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function writePersistedMultiFallback(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(MULTI_FALLBACK_LS_KEY, String(Date.now()));
  } catch {
    // localStorage can throw (private browsing, quota, etc.) —
    // not worth surfacing; we just don't get persistence.
  }
}

/** True only in the native iOS app (Capacitor WKWebView) with the native
 *  Stockfish plugin registered. There we run Stockfish as a real ARM binary
 *  instead of asm.js in the WebView — no 1.58MB re-parse, no worker-kill, no
 *  init-timeout thrash (David 2026-07-05 PostHog), and vastly faster. Web +
 *  Android + mobile-web keep the JS engine, so this is false there. */
function isNativeIosStockfishAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'ios' &&
      Capacitor.isPluginAvailable('StockfishNative')
    );
  } catch {
    return false;
  }
}

/**
 * Worker-compatible adapter over the native Stockfish plugin. Presents the
 * exact surface the engine uses on a `Worker` (`postMessage`, `onmessage`,
 * `onerror`, `addEventListener('message')`, `removeEventListener`,
 * `terminate`) so the UCI state machine in `StockfishEngine` is UNCHANGED —
 * only the transport differs. Outbound commands are queued until the async
 * `start()` completes, then flushed; inbound UCI lines arrive on the plugin's
 * `output` listener and are delivered as `MessageEvent`-shaped objects.
 */
class NativeStockfishTransport {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  private readonly _msgHandlers = new Set<(event: MessageEvent<string>) => void>();
  private readonly _outQueue: string[] = [];
  private _ready = false;
  private _dead = false;
  private _listenerHandle: { remove: () => Promise<void> } | null = null;

  constructor() {
    void this._boot();
  }

  private async _boot(): Promise<void> {
    try {
      this._listenerHandle = await StockfishNative.addListener(
        'output',
        (data: { line: string }) => this._deliver(data?.line ?? ''),
      );
      await StockfishNative.start();
      if (this._dead) return;
      this._ready = true;
      for (const cmd of this._outQueue.splice(0)) {
        void StockfishNative.cmd({ cmd }).catch((err: unknown) => this._fail(err));
      }
    } catch (err) {
      this._fail(err);
    }
  }

  private _deliver(line: string): void {
    if (this._dead || !line) return;
    const event = { data: line } as MessageEvent<string>;
    this.onmessage?.(event);
    for (const handler of [...this._msgHandlers]) handler(event);
  }

  private _fail(err: unknown): void {
    if (this._dead) return;
    const message = `native stockfish transport failed: ${
      err instanceof Error ? err.message : String(err)
    }`;
    // Shape enough of an ErrorEvent for the engine's onerror handler (reads
    // `.message`, calls `.preventDefault?.()`).
    const event = { message, preventDefault() {} } as unknown as ErrorEvent;
    this.onerror?.(event);
  }

  postMessage(cmd: string): void {
    if (this._dead) return;
    if (this._ready) void StockfishNative.cmd({ cmd }).catch((err: unknown) => this._fail(err));
    else this._outQueue.push(cmd);
  }

  addEventListener(type: 'message', listener: (event: MessageEvent<string>) => void): void {
    if (type === 'message') this._msgHandlers.add(listener);
  }

  removeEventListener(type: 'message', listener: (event: MessageEvent<string>) => void): void {
    if (type === 'message') this._msgHandlers.delete(listener);
  }

  terminate(): void {
    this._dead = true;
    this._msgHandlers.clear();
    this.onmessage = null;
    this.onerror = null;
    const handle = this._listenerHandle;
    this._listenerHandle = null;
    void handle?.remove().catch(() => {});
    void StockfishNative.exit().catch(() => {});
  }
}

class StockfishEngine {
  // Last init stage the (lila) bridge reported via a `__sfstage__` marker —
  // folded into the init-timeout message to name where the iOS hang occurs
  // (David 2026-06-15).
  private _lastInitStage: string | null = null;
  // Wall-clock ms of the last message received from the current worker (any
  // message: __sfstage__, error:, info, uciok, readyok, bestmove). The
  // asm/iOS liveness guard reads this to tell a slow-but-alive worker (still
  // streaming info) apart from a dead one (silent) before tearing it down.
  // Reset when a new worker is spawned.
  private _lastMessageAt = 0;
  /** The UCI options the current worker listed at `uci`; null until it lists
   *  any (an engine that lists none is taken to support what it is sent). */
  private _engineOptions: Set<string> | null = null;

  /** Does the running engine have this UCI option? 🔒 The iPhone's asm build
   *  (Stockfish 10) has NO `UCI_LimitStrength` / `UCI_Elo` / `UCI_ShowWDL` —
   *  it answers "No such option" (UCI trace, iOS engine reads 2026-10-20). An
   *  Elo cap sent to it is ignored, and the Skill Level 20 sent beside it made
   *  the iPhone opponent play at FULL strength. */
  supportsOption(name: string): boolean {
    return this._engineOptions === null || this._engineOptions.has(name);
  }
  /** True when the page went hidden at any point during the CURRENT pending
   *  analysis. A suspended WebView stops executing the worker AND the page's
   *  own timers, so on resume every watchdog fires at once and a perfectly
   *  healthy engine is indistinguishable from a dead one — see the guard in
   *  recoverStuckAnalysis. Reset when a new analysis is armed. */
  private _hiddenDuringPending = false;
  /** One suspend-forgiveness per pending analysis, so a genuinely dead engine
   *  still recovers on the second window instead of being re-armed forever. */
  private _suspendReArmed = false;
  private _visibilityHooked = false;

  /** Watch for the page being backgrounded so a suspension can be told apart
   *  from an engine fault. Idempotent; no-op outside a browser. */
  private hookVisibility(): void {
    if (this._visibilityHooked) return;
    if (typeof document === 'undefined') return;
    this._visibilityHooked = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && this.pending) {
        this._hiddenDuringPending = true;
      }
    });
  }
  private worker: Worker | null = null;
  private isReady = false;
  /** Bumped by every teardown — a call restarts the engine only if it is unchanged since the call began. */
  private restartGen = 0;
  private pending: PendingAnalysis | null = null;
  /** The MultiPV the worker is set to (the init sends 3; `setMultiPv`
   *  changes it). Every read asks the cache for at least this many lines and
   *  is filed under the width it ran with. */
  private multiPvLines = DEFAULT_MULTIPV;
  private messageHandlers: Set<StockfishMessageHandler> = new Set();
  private statusHandlers: Set<StatusChangeHandler> = new Set();
  private initPromise: Promise<void> | null = null;
  private _status: StockfishStatus = 'idle';
  private _error: string | null = null;
  // Analysis queue — serializes requests so they don't cancel each other
  private _queue: QueueEntry[] = [];
  private _queueRunning = false;
  // Gate to ignore stale bestmove/info from a stopped analysis
  private _analysisStarted = false;
  // Worker-crash retry counter; resets on successful initialize.
  private _crashRetries = 0;
  // Set true once the engine has surfaced "engine unavailable" so we
  // don't keep trying to reinit on every analyze call.
  private _permanentlyUnavailable = false;
  // Which Stockfish bundle the current worker was spawned from. Used
  // to gate multi-thread-only setoptions during the init handshake.
  private workerVariant: StockfishVariant = 'single';
  // Serialization chain for brain-priority analyses. Each new brain
  // call appends a fresh promise; the previous one is awaited before
  // the new call enters its handshake. Prefetch calls bypass the
  // mutex (they are dropped when a brain is in flight, or supersede
  // an in-flight prefetch).
  private _brainMutex: Promise<void> = Promise.resolve();
  /** A STUDENT'S QUESTION HOLDS THE ENGINE (WO-DANYA-01, David 2026-09-24:
   *  "stop calculations and answer question"). While set, every new analysis
   *  on this singleton waits for it to clear, so the question — worked out on a
   *  dedicated pool worker — has the device to itself. */
  private _questionHold: Promise<void> | null = null;
  /** Bumped by `supersedeWaiting`: reads queued before it are stale. */
  private _supersedeEpoch = 0;
  // Sticky once the multi-thread bundle has failed at runtime in
  // this app session OR on this device in a previous session. Once
  // true, every subsequent initialize() call goes straight to the
  // single-threaded variant. Persisted to localStorage on first
  // failure so a fresh page load doesn't re-probe a known-broken
  // multi-thread bundle (saves ~2 s of init on every load on
  // affected devices).
  private _runtimeFallbackAttempted = readPersistedMultiFallback();
  // Sticky once the native iOS Stockfish plugin has failed to boot in this
  // session. When set, initialize() stops picking `ios-native` and falls back
  // to the asm.js Worker so the iOS app is never left with no engine.
  private _nativeFallbackAttempted = false;
  // One replacement of a SILENT single-thread worker per session (see
  // SINGLE_SILENT_RETRY_MS).
  private _singleSilentRetryUsed = false;
  // Phase 8 — coalesce worker error spam. Multi-thread crashes can
  // emit 60+ ErrorEvents in ~100ms; we want one audit-log row, not
  // 60. Tracks the first error timestamp + count in the current
  // dedup window.
  private _workerErrorWindow: { startedAt: number; count: number } | null = null;
  // Phase 8 — single-thread OOM retry budget. Capped at one retry
  // per session to avoid a tight spin if the host is genuinely out
  // of memory. Reset on successful init.
  private _singleThreadOomRetryUsed = false;

  get status(): StockfishStatus {
    return this._status;
  }

  get error(): string | null {
    return this._error;
  }

  private setStatus(status: StockfishStatus, error?: string): void {
    this._status = status;
    this._error = error ?? null;
    this.statusHandlers.forEach((h) => h(status, error));
  }

  onStatusChange(handler: StatusChangeHandler): () => void {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  // Init-failure cooldown. When the worker init throws (commonly:
  // `WebAssembly.Memory(): could not allocate memory` on a memory-
  // pressured device), subsequent callers should fail-fast for a
  // window instead of re-entering the init flow and re-OOMing. The
  // audit (2026-05-14 scenario 25 + 26) captured 1.3M browser-level
  // pageerror events when consumer-side useEffects re-called
  // analyzePosition in a tight loop after each OOM. The cooldown
  // window bounds the cascade to "a few errors then silent fail-fast"
  // and recovers on its own when the memory pressure clears.
  //
  // 2026-05-17 audit caught the original 30s being too long in
  // practice: a single init timeout poisoned every subsequent
  // opponent move during /openings/<id>/play (random moves for ~30s
  // until cooldown expired). Reduced to 5s — still bounds the
  // OOM cascade (the cascade fires in milliseconds, not seconds)
  // but recovers fast enough that human-paced play doesn't stall.
  private _initFailedAt: number | null = null;
  private static readonly INIT_COOLDOWN_MS = 5_000;
  /** Ends the start in progress: set by `initialize`, called by every reset. */
  private _endStart: (() => void) | null = null;

  /** A RESET ENDS THE START IN PROGRESS (2026-10-21). A reset drops the worker
   *  mid-start; the start's own timers — the 5 s early failure, the 45 s
   *  overall, the uci re-send — and its delayed fallback spawns then acted on
   *  an engine that had moved on: a fallback worker spawned on a destroyed
   *  engine, an early-failure timer killed the NEXT start's worker, `uci` was
   *  re-sent to it, and 45 s later a working engine was flagged 'error'. */
  private endStartInProgress(): void {
    const end = this._endStart;
    this._endStart = null;
    end?.();
  }

  async initialize(): Promise<void> {
    if (this._permanentlyUnavailable) {
      throw new EngineUnavailableError('Stockfish engine unavailable (exhausted crash retries)');
    }
    if (this._initFailedAt !== null && Date.now() - this._initFailedAt < StockfishEngine.INIT_COOLDOWN_MS) {
      throw new EngineUnavailableError('Stockfish init cooldown — try again in a few seconds');
    }
    if (this.initPromise) return this.initPromise;

    this.setStatus('loading');
    console.log('[Stockfish] Initializing worker...');

    this.initPromise = new Promise((resolve, reject) => {
      // COLD-BOOT FLOOD GUARD (2026-07-13, full-game prod audit root-cause).
      // The multi-thread build spawns Emscripten PTHREAD sub-workers. When the
      // multi-thread wasm fails to load on a constrained host (the CI runner's
      // slow/interrupted 7MB CDN fetch — a real desktop with a normal
      // connection boots it clean), a pthread sub-worker throws UNCAUGHT. Those
      // escape `this.worker.onerror` (which only covers the MAIN worker), so
      // nothing preventDefault()s them: they hit window.onerror /
      // installGlobalErrorHooks (one IndexedDB write + main-thread block each)
      // and FLOOD — run 29232631772 logged 1,188 `t.startsWith is not a
      // function` page errors before the 5s early-failure timer finally fell
      // back. This capture-phase listener catches the FIRST stockfish-sourced
      // page error, suppresses the flood, and trips the fallback immediately —
      // capping the damage at ~1 error + a fast, clean switch to single-thread.
      let mtFloodGuard: ((event: ErrorEvent) => void) | null = null;
      const removeMtFloodGuard = (): void => {
        if (
          mtFloodGuard !== null &&
          typeof window !== 'undefined' &&
          typeof window.removeEventListener === 'function'
        ) {
          window.removeEventListener('error', mtFloodGuard, true);
        }
        mtFloodGuard = null;
      };
      const overallTimeoutId = setTimeout(() => {
        if (ended) return;
        // Fold in the last init stage the worker reported (David 2026-06-15):
        // the iOS lila init HANGS, and the last `__sfstage__` marker names
        // exactly where (import / instantiate / runtime) so we can fix the
        // real hang point instead of guessing.
        const msg = `Stockfish initialization timed out after 45s (last stage: ${this._lastInitStage ?? 'none — worker never signaled'})`;
        clearUciRetry();
        removeMtFloodGuard();
        console.error('[Stockfish]', msg);
        this.setStatus('error', msg);
        reject(new Error(msg));
      }, INIT_TIMEOUT_MS);

      // CAP the thread count (perf fix 2026-09-08). Using every core made the
      // singleton engine — alongside the WASM analysis pool and per-turn ponder —
      // oversubscribe the CPU and the machine felt "maxed out". This is a TEACHING
      // app: at the depths we narrate from, Stockfish returns the same best move on
      // 4 threads as on 16, so the extra cores only heat the CPU. Cap at 4 and
      // leave a core for the UI/main thread.
      const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
      const threadCount = Math.max(1, Math.min(4, cores - 1));
      const hashMb = 64;

      // Track the early-failure timer for the multi-thread variant so
      // we can clear it once uciok is received OR when fallback runs.
      let earlyFailureTimer: ReturnType<typeof setTimeout> | null = null;

      // COLD-BOOT HANDSHAKE RACE (2026-07-13, caught by the full-game prod
      // audit): on a slow first load the Emscripten worker's boot-time glue
      // handler is installed before the engine module's real UCI handler.
      // A `uci` sent into that window is EATEN by the glue ("worker.js
      // received unknown command undefined") — no uciok ever comes, init
      // times out, and the coach never makes its first move. `uci` is
      // idempotent, so re-send it every few seconds until uciok lands;
      // a re-send after WASM-ready always reaches the real handler.
      let uciRetryTimer: ReturnType<typeof setInterval> | null = null;
      const clearUciRetry = (): void => {
        if (uciRetryTimer !== null) {
          clearInterval(uciRetryTimer);
          uciRetryTimer = null;
        }
      };

      // Ended by a reset (`endStartInProgress`): nothing of this start runs again.
      let ended = false;
      this._endStart = (): void => {
        if (ended) return;
        ended = true;
        clearTimeout(overallTimeoutId);
        if (earlyFailureTimer !== null) {
          clearTimeout(earlyFailureTimer);
          earlyFailureTimer = null;
        }
        clearUciRetry();
        removeMtFloodGuard();
        reject(new EngineResetError());
      };

      const tryStart = (forceSingle: boolean): void => {
        if (ended) return;
        let resolved: ResolvedWorker;
        // iOS ALWAYS delegates to resolveWorkerUrl(), which pins iOS to the
        // asm.js build — never multi (it OOMs the iPhone heap) and never the
        // WASM single build (it `call_indirect`-traps on WebKit). The
        // force-single / sticky-fallback branches below are for NON-iOS hosts
        // recovering from a multi-thread failure; iOS short-circuits before
        // them so a multi crash there can never route iOS to the broken single
        // build (David 2026-06-28, after the iOS multi-OOM cascade in PostHog).
        if (isNativeIosStockfishAvailable() && !this._nativeFallbackAttempted) {
          // Native iOS app: run Stockfish as an ARM binary via the plugin,
          // bypassing the asm.js WebView engine entirely. `url` is unused —
          // the construction branch keys off `variant === 'ios-native'`.
          resolved = {
            url: '',
            variant: 'ios-native',
            reason: 'iOS native Stockfish plugin (asm.js WebView bypass)',
            workerType: 'classic',
          };
        } else if (isIosSafari()) {
          resolved = resolveWorkerUrl();
        } else if (forceSingle) {
          resolved = {
            url: STOCKFISH_ST_URL,
            variant: 'single',
            reason: 'runtime fallback after multi-thread bundle failure',
            workerType: 'classic',
          };
        } else if (this._runtimeFallbackAttempted) {
          // Sticky: a previous initialize() in this session already
          // discovered that multi-thread is broken on this host. Skip
          // probing it again.
          resolved = {
            url: STOCKFISH_ST_URL,
            variant: 'single',
            reason: 'sticky fallback (multi previously failed at runtime)',
            workerType: 'classic',
          };
        } else {
          resolved = resolveWorkerUrl();
        }

        this.workerVariant = resolved.variant;
        console.log(
          `[Stockfish] Using ${resolved.variant}-threaded variant: ${resolved.reason}`,
        );
        void logAppAudit({
          kind: 'stockfish-variant-resolved',
          category: 'subsystem',
          source: 'stockfishEngine.initialize',
          summary: `variant=${resolved.variant} reason=${resolved.reason}`,
        });

        // Fallback is only meaningful for the multi-thread variant; if
        // we're already on single, a failure is a real init failure.
        const handleEarlyMultiFailure = (reason: string): void => {
          if (this.workerVariant !== 'multi') return;
          if (this._runtimeFallbackAttempted) return;
          this._runtimeFallbackAttempted = true;
          clearUciRetry();
          removeMtFloodGuard();
          // Persist so a fresh page load on this device doesn't
          // re-probe the known-broken multi-thread bundle.
          writePersistedMultiFallback();
          if (earlyFailureTimer !== null) {
            clearTimeout(earlyFailureTimer);
            earlyFailureTimer = null;
          }
          const totalErrors = this._workerErrorWindow?.count ?? 1;
          console.warn(
            `[Stockfish] Multi-thread variant failed at runtime (${totalErrors} error event${
              totalErrors === 1 ? '' : 's'
            }), falling back to single-threaded`,
          );
          void logAppAudit({
            kind: 'stockfish-variant-fallback',
            category: 'subsystem',
            source: 'stockfishEngine.initialize',
            summary: `multi failed at runtime, fell back to single (reason: ${reason}; ${totalErrors} error event${
              totalErrors === 1 ? '' : 's'
            } coalesced)`,
          });
          this.worker?.terminate();
          this.worker = null;
          // Phase 8 Bug B — give the browser time to reclaim the
          // multi-thread WASM heap BEFORE spawning the single-thread
          // worker. Without this delay, the single-thread spawn OOMs
          // because the multi-thread pages haven't been freed yet.
          // ~100ms is enough on Chrome 120 (audit confirmed the
          // single-thread OOM came ~95ms after the multi crash).
          setTimeout(() => tryStart(true), WASM_RECLAIM_DELAY_MS);
        };

        // Native iOS engine failed (errored OR hung silently past the early
        // window) — demote to the asm.js Worker, sticky for the session, so the
        // app is NEVER left engine-less. Idempotent: the first caller wins; a
        // later error/timeout after we've already demoted is a no-op. Fixes the
        // 45s "worker never signaled" thrash (PostHog 2026-07-24).
        const demoteNativeToAsm = (reason: string): void => {
          if (this.workerVariant !== 'ios-native') return;
          if (this._nativeFallbackAttempted) return;
          this._nativeFallbackAttempted = true;
          clearUciRetry();
          void logAppAudit({
            kind: 'stockfish-variant-fallback',
            category: 'subsystem',
            source: 'stockfishEngine.initialize',
            summary: `native iOS engine failed (${reason.slice(0, 120)}); falling back to asm.js`,
          });
          if (earlyFailureTimer !== null) {
            clearTimeout(earlyFailureTimer);
            earlyFailureTimer = null;
          }
          this.worker?.terminate();
          this.worker = null;
          setTimeout(() => tryStart(false), WASM_RECLAIM_DELAY_MS);
        };

        try {
          // WO-STOCKFISH-SWAP — module worker shape for the lila
          // bridge (which uses ES module imports); classic worker
          // for the legacy stockfish-18-lite bundle.
          this.worker = resolved.variant === 'ios-native'
            ? (new NativeStockfishTransport() as unknown as Worker)
            : resolved.workerType === 'module'
              ? new Worker(resolved.url, { type: 'module' })
              : new Worker(resolved.url);
          // Fresh worker → reset liveness clock so a stale timestamp from a
          // prior worker can't make this one look alive before it speaks.
          this._lastMessageAt = Date.now();
          this._engineOptions = null;

          // Arm the cold-boot flood guard for multi ONLY: catch the first
          // pthread sub-worker error (which escapes this.worker.onerror),
          // suppress the flood, and fall back immediately. Scoped tightly to
          // errors sourced from the /stockfish/ worker script so it never
          // swallows unrelated app errors, and torn down the moment init
          // settles (uciok / fallback / timeout).
          if (
            resolved.variant === 'multi' &&
            typeof window !== 'undefined' &&
            typeof window.addEventListener === 'function'
          ) {
            mtFloodGuard = (event: ErrorEvent): void => {
              if (this.workerVariant !== 'multi' || this._runtimeFallbackAttempted) return;
              const src = typeof event.filename === 'string' ? event.filename : '';
              // 🔒 A MESSAGE-LESS ERROR DURING MULTI BOOT IS THE PTHREAD STORM (#21,
              // measured 2026-09-20 with audit-engine-worker-census-prod): on a
              // reopened review the multi engine's shared memory could not be
              // allocated, the runtime spawned ~120 pthread Workers in 5 s, and
              // every failed start raised an ErrorEvent with NO filename and NO
              // message — 761,548 of them, none matching '/stockfish/', so this
              // guard never tripped and the 5 s early-failure window ran its
              // full course while the renderer wedged. Before `uciok`, the only
              // thing on this page that raises bare ErrorEvents by the dozen is
              // the engine's own pthread runtime; a real app error carries a
              // filename or a message. Trip on either shape — never on an app error.
              const bare = !src && !(typeof event.message === 'string' && event.message.trim());
              if (!src.includes('/stockfish/') && !bare) return;
              // Emscripten pthread sub-worker crashed uncaught during multi
              // boot (wasm load failure on a constrained host). Kill the flood
              // and switch to single-thread now — don't wait out the 5s timer
              // while ~1000 more errors pile into installGlobalErrorHooks.
              event.preventDefault();
              event.stopImmediatePropagation();
              handleEarlyMultiFailure(
                `pthread sub-worker crashed during multi boot: ${(event.message ?? '').slice(0, 120)}`,
              );
            };
            window.addEventListener('error', mtFloodGuard, true);
          }

          this.worker.onmessage = (event: MessageEvent<string>) => {
            // Liveness heartbeat — ANY message means the worker is running.
            this._lastMessageAt = Date.now();
            const line = event.data;
            // Bridge init stage marker (David 2026-06-15) — records where the
            // iOS init hang occurs; NOT a UCI line, so consume it here.
            if (typeof line === 'string' && line.startsWith('__sfstage__ ')) {
              this._lastInitStage = line.slice('__sfstage__ '.length);
              return;
            }
            // The lila/sf16-7 bridge (iOS path) reports failures as
            // `error: ...` UCI lines (bridge-init / bridge-uci failed).
            // handleMessage only parses info/bestmove and silently drops
            // these — which is why a dead eval bar gives NO signal. Surface
            // them to the audit stream and unblock any hung analysis.
            if (typeof line === 'string' && /^error:/i.test(line)) {
              this.surfaceWorkerError(line);
            }
            // ── THE `eval` CAPTURE ────────────────────────────────────────
            // `handleMessage` only parses info/bestmove, so the eval table —
            // an ASCII board of per-piece contributions — would be dropped
            // exactly like every other field this session found on the floor.
            // Armed only while `evalCapture` is set, so the normal path is
            // untouched.
            if (this.evalCapture) {
              this.evalCapture.lines.push(line);
              // The asm build (Stockfish 10) ends its table with "Total
              // evaluation" and has no per-piece table at all: it answers ''
              // now instead of after the 2.5 s timeout every Learn turn waited
              // out on the iPhone (iOS engine reads, 2026-10-20).
              const asmDone = this.workerVariant === 'asm' && /^Total evaluation/.test(line);
              if (/^Final evaluation/.test(line) || asmDone) {
                const cap = this.evalCapture;
                this.evalCapture = null;
                if (cap.timer) clearTimeout(cap.timer);
                cap.resolve(asmDone ? '' : cap.lines.join('\n'));
              }
            }
            // The options this build actually has (`option name X type …`,
            // before `uciok`) — see `supportsOption`.
            if (typeof line === 'string' && line.startsWith('option name ')) {
              const name = /^option name (.+?) type /.exec(line)?.[1];
              if (name) (this._engineOptions ??= new Set<string>()).add(name);
            }
            this.handleMessage(line);
          };

          this.worker.onerror = (error) => {
            // Capture the failing file:line:col (David 2026-06-15 root-cause
            // hunt) — for a worker SCRIPT load/parse failure `error.message`
            // is empty, but `filename`/`lineno` name the resource that died,
            // which is what was missing when the iOS lila crash logged blank.
            const ee = error as Partial<ErrorEvent>;
            const loc = ee.filename
              ? ` @ ${ee.filename}:${ee.lineno ?? '?'}:${ee.colno ?? '?'}`
              : '';
            const msg =
              (error.message || 'Uncaught RuntimeError or worker load failure') + loc;
            // Phase 8 Bug A — suppress the bubble to window.onerror.
            // A crashing multi-thread bundle emits 60+ ErrorEvents
            // in ~100ms; if any of those reach the global error
            // handler, installGlobalErrorHooks logs each one to
            // IndexedDB and blocks the main thread for hundreds of
            // ms. preventDefault() + the dedup window below cap
            // worker-crash audit volume at 1 row per ~500ms.
            error.preventDefault?.();
            // Coalesce console + audit logging within the dedup
            // window so we don't spam either.
            const now = Date.now();
            const inWindow =
              this._workerErrorWindow !== null &&
              now - this._workerErrorWindow.startedAt <
                WORKER_ERROR_DEDUP_WINDOW_MS;
            if (inWindow && this._workerErrorWindow) {
              this._workerErrorWindow.count += 1;
              return true;
            }
            this._workerErrorWindow = { startedAt: now, count: 1 };
            console.error('[Stockfish] worker.onerror:', msg);
            // Native iOS engine errored during boot — demote to asm.js.
            if (
              this.workerVariant === 'ios-native' &&
              !this._nativeFallbackAttempted
            ) {
              demoteNativeToAsm(msg);
              return true;
            }
            // Multi-thread bundle failed early — try the runtime
            // fallback before treating this as a fatal init error.
            if (
              this.workerVariant === 'multi' &&
              !this._runtimeFallbackAttempted
            ) {
              handleEarlyMultiFailure(msg);
              return true;
            }
            // Phase 8 Bug C — single-thread also OOM'd. Retry once
            // after a backoff so a transient memory-pressure event
            // doesn't leave the engine permanently unavailable.
            // Detect OOM by message content (WebAssembly.instantiate
            // throws "Out of memory: Cannot allocate Wasm memory").
            const isOom =
              /out of memory|cannot allocate wasm memory/i.test(msg);
            if (
              this.workerVariant === 'single' &&
              isOom &&
              !this._singleThreadOomRetryUsed
            ) {
              this._singleThreadOomRetryUsed = true;
              console.warn(
                `[Stockfish] Single-thread spawn OOM. Retrying after ${SINGLE_THREAD_RETRY_DELAY_MS}ms`,
              );
              void logAppAudit({
                kind: 'stockfish-variant-fallback',
                category: 'subsystem',
                source: 'stockfishEngine.initialize',
                summary: `single-thread OOM; retry-with-backoff (${SINGLE_THREAD_RETRY_DELAY_MS}ms)`,
              });
              this.worker?.terminate();
              this.worker = null;
              if (earlyFailureTimer !== null) {
                clearTimeout(earlyFailureTimer);
                earlyFailureTimer = null;
              }
              setTimeout(() => tryStart(true), SINGLE_THREAD_RETRY_DELAY_MS);
              return true;
            }
            clearTimeout(overallTimeoutId);
            if (earlyFailureTimer !== null) {
              clearTimeout(earlyFailureTimer);
              earlyFailureTimer = null;
            }
            this.setStatus('error', msg);
            this.initPromise = null;
            reject(new Error(msg));
            return true;
          };

          // 5-second early-failure window. If multi-thread doesn't
          // reach `uciok` in that time, the bundle is hung in pthread
          // spawn — fall back instead of waiting for the 45s overall
          // timeout. Single-threaded init has no early window; it
          // either initializes within 45s or it doesn't.
          if (resolved.variant === 'multi') {
            earlyFailureTimer = setTimeout(() => {
              handleEarlyMultiFailure('no uciok within 5s of spawn');
            }, MT_EARLY_FAILURE_WINDOW_MS);
          } else if (resolved.variant === 'single' && !this._singleSilentRetryUsed) {
            // A SILENT single-thread worker is replaced once, not waited out for
            // 45s (PostHog 2026-09-23: "Stockfish initialization timed out after
            // 45s (last stage: none — worker never signaled)" on variant=single).
            // Only TOTAL silence counts: a worker that has said anything at all
            // is alive and compiling, and is left to finish. One retry per
            // session, so a host that genuinely cannot run it still reaches the
            // 45s verdict instead of looping.
            const spawnedAt = this._lastMessageAt;
            earlyFailureTimer = setTimeout(() => {
              earlyFailureTimer = null;
              if (this.isReady || this._lastMessageAt !== spawnedAt) return;
              this._singleSilentRetryUsed = true;
              void logAppAudit({
                kind: 'stockfish-variant-fallback',
                category: 'subsystem',
                source: 'stockfishEngine.initialize',
                summary: `single-thread worker silent for ${SINGLE_SILENT_RETRY_MS}ms after spawn — replaced once with a fresh worker`,
              });
              this.worker?.terminate();
              this.worker = null;
              setTimeout(() => tryStart(true), WASM_RECLAIM_DELAY_MS);
            }, SINGLE_SILENT_RETRY_MS);
          } else if (resolved.variant === 'ios-native') {
            // The native plugin can hang SILENTLY (registers available, never
            // signals uciok, never fires onerror). Without this timer that case
            // waited the full 45s INIT_TIMEOUT_MS and re-picked ios-native next
            // init → an endless 45s freeze with a dead eval bar. Fail fast to
            // the bulletproof asm.js build instead (PostHog 2026-07-24).
            earlyFailureTimer = setTimeout(() => {
              demoteNativeToAsm('no uciok within 8s of native spawn');
            }, NATIVE_EARLY_FAILURE_WINDOW_MS);
          }

          const initHandler = (event: MessageEvent<string>): void => {
            if (event.data === 'uciok') {
              clearUciRetry();
              removeMtFloodGuard();
              // uciok received — multi is past the danger zone.
              if (earlyFailureTimer !== null) {
                clearTimeout(earlyFailureTimer);
                earlyFailureTimer = null;
              }
              if (this.workerVariant === 'multi') {
                this.send(`setoption name Threads value ${threadCount}`);
                this.send(`setoption name Hash value ${hashMb}`);
                console.log(
                  `[Stockfish] threads=${threadCount} hash=${hashMb}MB`,
                );
              } else {
                console.log(
                  '[Stockfish] single-threaded variant — skipping Threads/Hash setup',
                );
              }
              this.send(`setoption name MultiPV value ${DEFAULT_MULTIPV}`);
              this.multiPvLines = DEFAULT_MULTIPV;
              // ── ASK THE ENGINE FOR ITS WIN/DRAW/LOSS READ ────────────────
              //
              // David 2026-08-15: "widen the scope of our computer to capture
              // everything stockfish gives us. I want every stockfish point
              // narrated at the computed narration tier."
              //
              // Stockfish emits `wdl <win> <draw> <loss>` in permille alongside
              // every score — but ONLY when asked, and nothing asked. It is the
              // single most teachable number the engine produces: "+0.7" means
              // nothing to a student, "you hold this three times in four" is a
              // sentence. Centipawns also compress badly at the extremes, where
              // WDL keeps saying something useful.
              //
              // Free: it rides `info` lines the parser is already reading, so
              // there is no extra search and no extra round trip.
              this.send('setoption name UCI_ShowWDL value true');
              // ONE ucinewgame per engine session — initializes the hash tables
              // at the configured size and starts clean. It is deliberately NOT
              // sent per analysis (that would clear the transposition table
              // before every search, forcing a cold search from scratch each
              // move — David 2026-07-03). Keeping the table warm lets
              // consecutive positions in a game (each one ply deeper) reuse the
              // prior search tree and reach depth far faster, which matters most
              // for the slow iOS asm.js build.
              this.send('ucinewgame');
              this.send('isready');
              return;
            }
            if (event.data === 'readyok') {
              clearTimeout(overallTimeoutId);
              this.worker?.removeEventListener('message', initHandler);
              this.isReady = true;
              this._crashRetries = 0;
              this._initFailedAt = null; // clear cooldown on success
              // Reset Phase 8 retry budgets on successful ready.
              this._singleThreadOomRetryUsed = false;
              this._workerErrorWindow = null;
              console.log(
                `[Stockfish] Engine ready (${this.workerVariant}-threaded WASM)`,
              );
              this.setStatus('ready');
              resolve();
            }
          };

          this.worker.addEventListener('message', initHandler);
          this.send('uci');
          // Re-send until the handshake answers (cleared on uciok /
          // fallback / timeout) — see the cold-boot race note above.
          clearUciRetry();
          uciRetryTimer = setInterval(() => {
            if (this.isReady || !this.worker) {
              clearUciRetry();
              return;
            }
            this.send('uci');
          }, 3_000);
        } catch (error) {
          // Synchronous throw during worker construction (rare, e.g.
          // the worker URL itself is malformed). Multi-thread gets
          // the runtime-fallback chance; single-thread cannot.
          if (
            this.workerVariant === 'multi' &&
            !this._runtimeFallbackAttempted
          ) {
            handleEarlyMultiFailure(
              error instanceof Error ? error.message : String(error),
            );
            return;
          }
          clearTimeout(overallTimeoutId);
          if (earlyFailureTimer !== null) {
            clearTimeout(earlyFailureTimer);
            earlyFailureTimer = null;
          }
          const msg = error instanceof Error ? error.message : String(error);
          console.error('[Stockfish] Init error:', msg);
          this.setStatus('error', msg);
          this.initPromise = null;
          reject(error instanceof Error ? error : new Error(msg));
        }
      };

      tryStart(false);
    });

    return this.initPromise.catch((err: unknown) => {
      // A reset is not a crash: no cooldown, no crash count.
      if (err instanceof EngineResetError) throw err;
      // Surface init failures as crash events so the retry path can run.
      // ALSO record the failure timestamp so subsequent initialize()
      // calls in the next 30s fail-fast instead of re-OOMing.
      this._initFailedAt = Date.now();
      this.handleWorkerCrash(err instanceof Error ? err.message : String(err));
      throw err;
    });
  }

  /**
   * Wipe the broken worker and try once more, up to MAX_CRASH_RETRIES.
   * After the cap, mark the engine permanently unavailable so callers
   * (the brain, post-game review, hint system) can degrade gracefully.
   */
  private handleWorkerCrash(reason: string): void {
    // Record the failure for the init cooldown gate (idempotent —
    // initialize()'s own catch sets this too; covering both paths).
    this._initFailedAt = Date.now();
    this._crashRetries += 1;
    console.error(
      `[Stockfish] Worker crashed (attempt ${this._crashRetries}/${MAX_CRASH_RETRIES}): ${reason}`,
    );
    // Surface engine crash / init-failure to the audit stream + PostHog.
    // Without this, an engine that dies before it ever starts an analysis
    // (e.g. the iOS lila/sf16-7 module worker failing to load in the
    // Capacitor WebView) produces ZERO signal — a dead eval bar with no
    // explanation (David 2026-06-15). This is the failure mode that
    // surfaceWorkerError + the stall watchdog can't see because no `go`
    // is ever sent. stockfish-error is a DEFECT kind → $exception → the
    // error-watch autofix loop.
    void logAppAudit({
      kind: 'stockfish-error',
      category: 'subsystem',
      source: 'stockfishEngine.handleWorkerCrash',
      summary: `worker crash/init-fail (variant=${this.workerVariant ?? '?'}, attempt ${this._crashRetries}/${MAX_CRASH_RETRIES}): ${reason.slice(0, 160)}`,
    });
    if (this.pending) {
      if (this.pending.hardTimeout) clearTimeout(this.pending.hardTimeout);
      this.pending.reject(new Error(`worker crashed: ${reason}`));
      this.pending = null;
    }
    this.worker?.terminate();
    this.worker = null;
    this.isReady = false;
    this.initPromise = null;
    if (this._crashRetries >= MAX_CRASH_RETRIES) {
      this._permanentlyUnavailable = true;
      this.setStatus(
        'error',
        'engine unavailable, coaching from position only',
      );
      // Reject every queued analysis so no caller hangs forever.
      for (const entry of this._queue) {
        entry.reject(new Error('engine unavailable'));
      }
      this._queue = [];
      this._queueRunning = false;
      return;
    }
    console.log('[Stockfish] Worker crashed, reinitializing...');
    // Don't await — let the next analyze call drive reinit naturally.
  }

  /** Reject the in-flight analysis and reset the (presumed dead) worker so
   *  the NEXT analyze spawns a fresh one. The recovery path for a worker
   *  that died silently — iOS background-kill mid-session, a WASM crash
   *  that didn't fire `onerror`, the single-thread iOS `call_indirect`
   *  fault — none of which ever emit `bestmove`, so the awaiting caller
   *  (the grounded coach answer) would otherwise hang forever and freeze
   *  the UI (David 2026-06-16). No-ops if `pending` already settled. */
  private recoverStuckAnalysis(reason: string): void {
    if (!this.pending) return;
    // 🔒 A BACKGROUNDED PAGE IS NOT A DEAD ENGINE (David 2026-09-05).
    //
    // iOS suspends the WebView when the app leaves the foreground: the worker
    // stops executing AND the page's own timers stop, so on resume every
    // watchdog fires at once and a healthy engine looks like it never answered.
    // Tearing down here is bad enough on its own (it throws away a warm engine,
    // and on asm the replacement costs a 45s cold compile) — but the real damage
    // is below: an `ios-native` teardown DEMOTES to asm.js for the whole
    // SESSION. So one app-switch while the coach was thinking permanently drops
    // the user onto the slowest engine we ship, for every coach answer, review
    // and sweep until they relaunch. Observed on David's device: a runtime stall
    // demoted ios-native mid-session, and the very next dispatch stalled again
    // on the cold asm engine it had been demoted to.
    //
    // If the page was hidden during this analysis the timeout proves nothing:
    // forgive it ONCE and re-arm a full window. A genuinely dead engine simply
    // fails the second window and recovers exactly as before.
    if (this._hiddenDuringPending && !this._suspendReArmed) {
      this._suspendReArmed = true;
      this._hiddenDuringPending = false;
      const held = this.pending;
      if (held.hardTimeout) clearTimeout(held.hardTimeout);
      held.hardTimeout = setTimeout(() => {
        if (this.pending === held) this.recoverStuckAnalysis(`${reason} (after suspend re-arm)`);
      }, ANALYSIS_HARD_TIMEOUT_MS);
      void logAppAudit({
        kind: 'stockfish-analysis-suspended',
        category: 'subsystem',
        source: 'stockfishEngine.recoverStuckAnalysis',
        summary: `${reason} — page was BACKGROUNDED during this analysis; not an engine fault. Re-armed once (variant=${this.workerVariant ?? '?'})`,
      });
      return;
    }
    // asm/iOS LIVENESS GUARD — do NOT tear down a slow-but-alive worker.
    // The asm.js build streams `info` lines during search and is slow to
    // honor `stop` on iOS WebKit; if it emitted a message within the
    // liveness window it's alive, and terminating it would force a 45s cold
    // re-parse of the 1.58MB asm bundle (the init-timeout thrash cascade,
    // David 2026-07-05 PostHog). Instead: re-send `stop` to nudge a
    // bestmove and re-arm a short re-check. Bounded by an absolute ceiling
    // from dispatch so a genuinely stuck search still recovers. A dead /
    // background-killed worker emits nothing → falls straight through to
    // the teardown below (the June-2026 freeze fix is preserved). Guarded
    // to the asm variant so every other variant keeps its exact behavior.
    if (this.workerVariant === 'asm') {
      const alive = Date.now() - this._lastMessageAt < ASM_WORKER_LIVENESS_MS;
      const startedAgo = Date.now() - (this.pending.startedAt ?? 0);
      if (alive && startedAgo < ASM_RECOVER_CEILING_MS) {
        const held = this.pending;
        held.stopSent = true;
        this.send('stop');
        if (held.hardTimeout) clearTimeout(held.hardTimeout);
        held.hardTimeout = setTimeout(() => {
          if (this.pending === held) {
            this.recoverStuckAnalysis(`${reason} (asm liveness re-check)`);
          }
        }, ASM_WORKER_LIVENESS_MS);
        return;
      }
    }
    const p = this.pending;
    this.pending = null;
    if (p.hardTimeout) clearTimeout(p.hardTimeout);
    // A MULTI worker that inited fine (uciok+readyok) then never returned
    // bestmove is the SAB/pthread search-deadlock some non-iOS browsers hit.
    // It fires no `onerror`, so handleEarlyMultiFailure never runs and the
    // demote flag stays false — the next initialize() respawns `multi` and
    // stalls again (the beta WEB loop: reset → multi → stall → reset …).
    // Wire the runtime stall into the SAME session-permanent + device-
    // persistent demote the init-failure path uses, so the next init takes
    // the sticky-single branch and future loads skip multi entirely. iOS is
    // already `asm`, so guarding on `multi` is sufficient.
    if (this.workerVariant === 'multi' && !this._runtimeFallbackAttempted) {
      this._runtimeFallbackAttempted = true;
      writePersistedMultiFallback();
      void logAppAudit({
        kind: 'stockfish-variant-fallback',
        category: 'subsystem',
        source: 'stockfishEngine.recoverStuckAnalysis',
        summary: `multi stalled at runtime (${reason}); demoted to single for the session + persisted`,
      });
    }
    // Same disease, other variant: `ios-native` that INITS fine (uciok) and then
    // never returns bestmove. Only the INIT-failure path (demoteNativeToAsm) set
    // `_nativeFallbackAttempted`, so a RUNTIME stall tore the transport down and
    // `tryStart` immediately re-picked `ios-native` — an endless
    // reset → stall → reset loop with a dead eval bar. Observed on David's
    // iPhone 2026-09-02 04:34:10 and 04:34:41 (two resets, two re-picks, zero
    // progress). The demote above was guarded to `multi` because "iOS is already
    // asm" — that stopped being true when the native plugin variant landed.
    // Demote for the SESSION so the next init falls to the bulletproof asm build.
    if (this.workerVariant === 'ios-native' && !this._nativeFallbackAttempted) {
      this._nativeFallbackAttempted = true;
      void logAppAudit({
        kind: 'stockfish-variant-fallback',
        category: 'subsystem',
        source: 'stockfishEngine.recoverStuckAnalysis',
        summary: `ios-native stalled at runtime (${reason}); demoted to asm.js for the session`,
      });
    }
    this.restartGen += 1;
    void logAppAudit({
      kind: 'stockfish-analysis-stalled',
      category: 'subsystem',
      source: 'stockfishEngine.recoverStuckAnalysis',
      summary: `${reason} — resetting worker (variant=${this.workerVariant ?? '?'})`,
    });
    try { this.worker?.terminate(); } catch { /* already gone */ }
    this.worker = null;
    this.isReady = false;
    this.initPromise = null;
    try { p.reject(new Error(`analysis aborted: ${reason}`)); } catch { /* ignore */ }
  }

  /** Force-teardown the current (dead / hung) worker so the NEXT analyze
   *  respawns a fresh one. Public so a caller that timed out BEFORE the 30s
   *  internal hard-timeout fired can recover a hung iOS worker immediately and
   *  retry, instead of waiting the backstop. Proven root cause (David 2026-07-04
   *  + node repro): the asm.js engine analyzes every position fine in <4s — the
   *  iOS WebKit Web Worker is what dies (memory/backgrounding), transiently and
   *  regardless of position/variant/depth. A fresh worker recovers. Same
   *  teardown as recoverStuckAnalysis; safe to call when idle (no-op-ish). */
  forceRestart(reason: string = 'caller-forced'): void {
    this.endStartInProgress();
    this.restartGen += 1;
    const p = this.pending;
    this.pending = null;
    if (p?.hardTimeout) clearTimeout(p.hardTimeout);
    void logAppAudit({
      kind: 'stockfish-analysis-stalled',
      category: 'subsystem',
      source: 'stockfishEngine.forceRestart',
      summary: `forced worker respawn (${reason}); variant=${this.workerVariant ?? '?'}`,
    });
    try { this.worker?.terminate(); } catch { /* already gone */ }
    this.worker = null;
    this.isReady = false;
    this.initPromise = null;
    if (p) { try { p.reject(new Error(`analysis aborted: forceRestart (${reason})`)); } catch { /* ignore */ } }
  }

  async analyzePosition(
    fen: string,
    depth: number = 18,
    options?: Record<string, string | number>,
    priority: AnalysisPriority = 'brain',
    read: ReadControl = {},
  ): Promise<StockfishAnalysis> {
    // Background work stands aside for the screen in use, then runs bounded.
    if (read.background) {
      await waitForForegroundQuiet();
      if (read.budgetMs === undefined) read = { ...read, budgetMs: BACKGROUND_READ_BUDGET_MS };
    }
    // THE ENGINE'S TIMELINE (`engineLedger`): asked, searched, answered.
    const led = ledgerAsk('read', fen, depth, typeof options?.searchmoves === 'string' ? options.searchmoves : null, priority);
    try {
      const r = await this._analyzePosition(fen, depth, options, priority, read, led);
      ledgerDone(led, led.startedAt === null ? 'shared' : 'done', r.depth);
      return r;
    } catch (err) {
      ledgerDone(led, err instanceof AnalysisInterruptedError ? 'interrupted' : 'error');
      throw err;
    }
  }

  private async _analyzePosition(
    fen: string,
    depth: number,
    options: Record<string, string | number> | undefined,
    priority: AnalysisPriority,
    read: ReadControl,
    led: EngineLedgerEntry,
  ): Promise<StockfishAnalysis> {
    const bypassQuestionHold = !!read.bypassQuestionHold;
    // The singleton works only for a surface the student is using: background
    // backfills wait while it is busy (`foregroundActivity`).
    if (!read.background) markForegroundActivity();
    const finished = finishedAnalysis(fen, depth);
    if (finished) return finished;
    // FEN cache short-circuit — if we've already analyzed this exact
    // position+depth, return the cached result without invoking the
    // worker. Per-analysis `options` (e.g. Skill Level overrides) are
    // intentionally NOT part of the key — those callers should bypass
    // by passing a cache-skip sentinel if needed. Today only the brain
    // and prefetch path call without options.
    // The width this read asks for: what the worker is set to right now.
    const wantLines = this.multiPvLines;
    if (!options) {
      const hit = stockfishCache.get(fen, depth, wantLines);
      if (hit) {
        void logAppAudit({
          kind: 'stockfish-cache-hit',
          category: 'subsystem',
          source: 'stockfishCache',
          summary: `fen=${fen.slice(0, 30)}... depth=${depth}`,
        });
        return stampAsked(hit, depth);
      }
      void logAppAudit({
        kind: 'stockfish-cache-miss',
        category: 'subsystem',
        source: 'stockfishCache',
        summary: `fen=${fen.slice(0, 30)}... depth=${depth}`,
      });
    }

    // Priority contention rules:
    //   1. Incoming brain call cancels any in-flight prefetch.
    //   2. Incoming prefetch is DROPPED if a brain call is in flight
    //      (real coaching work must not be preempted by speculative
    //      warming).
    //   3. Brain-on-brain serializes via `_brainMutex` — the in-flight
    //      brain eval runs to completion before the new one starts,
    //      since both are providing real coaching value.
    //
    // 🔒 RULE 2 IS EVALUATED BEFORE IN-FLIGHT COALESCING, AND HAS TO BE.
    //
    // The coalescing block below was added later and inserted ABOVE this, so a
    // prefetch that rule 2 says must be DROPPED would instead join the brain's
    // running search via `await shared` and block on it. The contract says a
    // prefetch arriving behind a brain eval goes away; what actually happened
    // is that it attached itself to the very work it was supposed to stay out
    // of the way of.
    //
    // Proven by probe (2026-08-15): with a brain eval in flight and its
    // bestmove withheld, the prefetch neither resolved nor rejected — it hung,
    // never reaching the worker at all. Two tests had been red on `main` long
    // enough to be assumed test rot; they were reporting this.
    //
    // A dropped prefetch must never join anything, so the drop decision comes
    // first. Coalescing still applies to every call that is NOT dropped here —
    // brain-on-brain and prefetch-on-prefetch keep sharing a search, which is
    // the duplicate-work saving it was added for.
    if (priority === 'prefetch' && this.pending?.priority === 'brain') {
      throw new PrefetchDroppedError();
    }

    // IN-FLIGHT COALESCING — share a search that is ALREADY RUNNING for this
    // exact position and depth instead of starting a second one. The cache
    // above is written only on COMPLETION, so before this, two callers racing
    // the same `(fen, depth)` both missed and both searched — and rule 3 below
    // serializes them, so the second one waited out the first and then paid
    // the same cost again, on the single worker, ahead of the narration's own
    // engine read. David's 2026-08-07 game log: 9 duplicate pairs / 43 misses.
    // A shared search that FAILS is not inherited — the joiner falls through
    // and runs its own.
    //
    // 🔒 A QUESTION'S READ NEVER JOINS. The in-flight entry for this position
    // may be a background read PARKED on the very hold the question owns, so
    // joining it waits for the question to finish — a deadlock broken only by
    // the caller's 12s race. Audit 2026-10-06: the first "couldn't they just
    // move their queen?" after a game timed out at 14s while the next one, on
    // a position nothing else had queued, answered in 366ms.
    if (!options && !bypassQuestionHold) {
      const shared = stockfishCache.inflight(fen, depth, wantLines);
      if (shared) {
        try {
          const result = await shared;
          // It was ASKED at this width; a search that RAN narrower (the
          // worker was narrowed before it dispatched) answers nothing wider.
          if ((stockfishCache.linesSearched(result) ?? 0) < wantLines) throw new Error('narrower read');
          void logAppAudit({
            kind: 'stockfish-cache-hit',
            category: 'subsystem',
            source: 'stockfishCache.coalesced',
            summary: `joined in-flight search fen=${fen.slice(0, 30)}... depth=${depth}`,
          });
          return result;
        } catch {
          /* the search we joined failed — run our own below */
        }
      }
    }

    // The epoch this read joined the line in; a later `supersedeWaiting`
    // makes it stale before it runs.
    const epoch = this._supersedeEpoch;
    const run = async (): Promise<StockfishAnalysis> => {
      // A question is being answered: background work waits its turn.
      while (this._questionHold && !bypassQuestionHold) {
        try { await this._questionHold; } catch { /* the hold settles either way */ }
      }
      // THE QUESTION SKIPS THE LINE: its reads never join the brain chain (the
      // background entries in it are waiting on the hold), and dispatch
      // directly on the engine the hold has already stopped.
      if (bypassQuestionHold) {
        return this._dispatchAnalysis(fen, depth, options, priority, led, read);
      }
      if (priority === 'brain') {
        // Append to the brain serialization chain. The previous entry
        // resolves either when the prior brain eval finishes or when it
        // fails — either way we're cleared to start. Prefetch in-flight
        // is fine; the Promise body below cancels it on entry.
        const prev = this._brainMutex;
        let release!: () => void;
        this._brainMutex = new Promise<void>((r) => {
          release = r;
        });
        try {
          await prev;
        } catch {
          /* prior brain rejected — we still proceed */
        }
        try {
          // SET ASIDE IS NOT ANSWERED: a read the coach's move or a hold took
          // the worker from runs again once they are done (at most a few
          // times), in its own place at the head of the line — never resolved
          // with the shallow depth it had reached.
          for (let attempt = 0; ; attempt += 1) {
            // Already in line when a question arrived: hold off again here, so a
            // queue that formed BEFORE the question never runs ahead of it (the
            // first local question waited ~14s behind exactly such a queue).
            while (this._questionHold) {
              try { await this._questionHold; } catch { /* settles either way */ }
            }
            // Superseded while it waited in line: the student asked something,
            // and the work this read was for has been dropped.
            if (epoch !== this._supersedeEpoch) throw new AnalysisInterruptedError();
            // …or its asker has moved on (the board it was for is gone).
            if (read.signal?.aborted) throw new AnalysisInterruptedError();
            try {
              return await this._dispatchAnalysis(fen, depth, options, priority, led, read);
            } catch (err) {
              if (err instanceof AnalysisInterruptedError && err.yielded && attempt < MAX_YIELD_RERUNS) continue;
              throw err;
            }
          }
        } finally {
          release();
        }
      }
      if (read.signal?.aborted) throw new AnalysisInterruptedError();
      return this._dispatchAnalysis(fen, depth, options, priority, led, read);
    };

    // Only the cacheable path is shareable — an `options` call carries
    // per-caller engine settings that are deliberately not part of the key.
    return options ? run() : stockfishCache.trackInflight(fen, depth, run(), wantLines);
  }

  private async _dispatchAnalysis(
    fen: string,
    depth: number,
    options: Record<string, string | number> | undefined,
    priority: AnalysisPriority,
    led?: EngineLedgerEntry,
    read: ReadControl = {},
  ): Promise<StockfishAnalysis> {
    await this.initialize();
    // A read never opens while the coach's move search owns the worker.
    while (this._exclusive) {
      try { await this._exclusive; } catch { /* settles either way */ }
    }

    return new Promise((resolve, reject) => {
      // If a previous analysis is pending, stop it and wait for bestmove
      // before starting the new one. With priority gating, the only
      // remaining cases here are:
      //   - incoming brain over in-flight prefetch (cancel prefetch)
      //   - incoming prefetch over in-flight prefetch (newer move's
      //     prefetch supersedes)
      //   - incoming brain after another brain's mutex released but
      //     before this entry runs (race; cancel)
      //   - a hold's read over a background read: the background read is SET
      //     ASIDE (yielded) and runs again after the hold, never answered
      if (this.pending) {
        const oldPending = this.pending;
        this.pending = null;
        if (oldPending.hardTimeout) clearTimeout(oldPending.hardTimeout);
        this.send('stop');
        oldPending.reject(new AnalysisInterruptedError(!oldPending.held && !!read.bypassQuestionHold));
      }

      const blackToMove = fen.split(' ')[1] === 'b';

      // Mark analysis as not yet started so stale bestmove from a
      // previously-stopped analysis is ignored (see handleMessage gate).
      this._analysisStarted = false;

      this.pending = {
        fen,
        resolve,
        reject,
        lines: new Map(),
        bestMove: '',
        depth: 0,
        askedDepth: depth,
        blackToMove,
        priority,
        cacheFen: options ? undefined : fen,
        cacheDepth: options ? undefined : depth,
        multiPv: this.multiPvLines,
        startedAt: Date.now(),
        held: !!read.bypassQuestionHold,
      };

      // Hard-recovery backstop covering the WHOLE window (readyok-never AND
      // bestmove-never). If the worker died silently this is the only thing
      // that settles the promise — without it the coach hangs forever
      // (David 2026-06-16 freeze). Cleared on bestmove in handleMessage.
      // Fresh analysis → fresh suspension bookkeeping.
      this.hookVisibility();
      this._hiddenDuringPending = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      this._suspendReArmed = false;

      const watchedPending = this.pending;
      this.pending.hardTimeout = setTimeout(() => {
        if (this.pending === watchedPending) {
          this.recoverStuckAnalysis(`no bestmove in ${ANALYSIS_HARD_TIMEOUT_MS}ms`);
        }
      }, ANALYSIS_HARD_TIMEOUT_MS);

      // NOTE: deliberately NO `ucinewgame` here — that would clear the
      // transposition table before every search, so each analysis would start
      // cold (David 2026-07-03). `ucinewgame` is sent ONCE at init; the table
      // then stays warm across the session so related positions (the next move
      // in a game) reuse the prior tree. `position fen` fully sets the board, so
      // reusing TT entries is always correct (they're Zobrist-keyed). We still
      // do the isready handshake to serialize cleanly after any prior stop.
      this.send('isready');

      // Wait for readyok before starting new analysis to avoid race with stop
      const readyHandler = (event: MessageEvent<string>): void => {
        if (event.data === 'readyok') {
          this.worker?.removeEventListener('message', readyHandler);
          // Set aside (or replaced) before its handshake answered: its `go`
          // must never be sent — the read now open would take its lines.
          if (this.pending !== watchedPending) return;
          // Apply per-analysis options (e.g. Skill Level). The worker is a
          // SINGLETON and UCI options PERSIST until changed — so a prior adaptive
          // opponent-move (getAdaptiveMove sets a LOW `Skill Level` to make
          // rating-appropriate mistakes) would silently weaken every later
          // FULL-STRENGTH analysis that shares the worker: the eval bar, the hint
          // engine, and the live punishment detector (David 2026-07-24 — these
          // MUST see the true best line). So NORMALIZE Skill Level every analysis:
          // a call that does not explicitly ask for a weakened engine gets full
          // strength (20). Only getAdaptiveMove, which passes an explicit low
          // Skill Level, gets the weakened engine.
          const opts = options ?? {};
          if (!('Skill Level' in opts)) {
            this.send('setoption name Skill Level value 20');
          }
          // The SAME normalization for the Elo cap (2026-10-04): the adaptive
          // opponent's depth-search fallback now arms `UCI_LimitStrength`, and
          // an option left armed on the singleton would cap every later
          // full-strength analysis (eval bar, hints, punishment detector).
          if (!('UCI_LimitStrength' in opts) && this.supportsOption('UCI_LimitStrength')) {
            this.send('setoption name UCI_LimitStrength value false');
          }
          for (const [key, value] of Object.entries(opts)) {
            // `searchmoves` is a GO argument, not an engine option: it limits
            // THIS search to the listed moves (MoveScorer).
            if (key === 'searchmoves') continue;
            this.send(`setoption name ${key} value ${value}`);
          }
          this.send(`position fen ${fen}`);
          // Variant-aware bounded search (see SEARCH_BUDGET_MS): slow
          // single-threaded variants get `movetime` alongside `depth` so the
          // search can NEVER outlive the budget; fast variants keep pure depth.
          // A caller's budget rides the same clock (`ReadControl.budgetMs`),
          // the shorter of the two — so it starts here, at `go`.
          const variantClock = this.workerVariant ? SEARCH_BUDGET_MS[this.workerVariant] : undefined;
          const callerClock = read.budgetMs !== undefined ? Math.max(1, Math.round(read.budgetMs)) : undefined;
          const budgetMs = variantClock !== undefined && callerClock !== undefined
            ? Math.min(variantClock, callerClock)
            : variantClock ?? callerClock;
          if (this.pending === watchedPending) {
            watchedPending.onVariantClock = variantClock !== undefined && budgetMs === variantClock;
          }
          const only = typeof opts.searchmoves === 'string' && opts.searchmoves ? ` searchmoves ${opts.searchmoves}` : '';
          this.send(budgetMs ? `go depth ${depth} movetime ${budgetMs}${only}` : `go depth ${depth}${only}`);
          this._analysisStarted = true;
          ledgerStart(led);
          read.onGo?.();
          // Stall watchdog: if THIS analysis is still pending after the
          // window (no bestmove came back), screen the dead engine to the
          // audit stream. Self-guarding — if pending resolved or was
          // replaced, the identity check fails and this no-ops, so no
          // cleanup is needed and the resolve/reject flow is untouched.
          const watched = this.pending;
          // Captured here, not read off `watched` inside the callback: the
          // pending slot is nullable, and `this.pending === watched` does not
          // narrow it for the compiler.
          const startedAt = watched?.startedAt ?? Date.now();
          setTimeout(() => {
            if (this.pending === watched && this._analysisStarted) {
              // 🚨 THIS LOG WAS UNTRIAGEABLE FOR A MONTH (PostHog, 2026-09-12).
              // 33 of these across 7 devices, and no way to tell an engine
              // fault from a suspended tab — so nobody could act on any of
              // them. The 30s path (`recoverStuckAnalysis`) already computes
              // exactly that distinction and says "page was BACKGROUNDED …
              // not an engine fault"; this watchdog knew none of it and
              // emitted wording that reads like a hang either way.
              //
              // `elapsedMs` is the sharper discriminator, not `hidden`: this
              // is a MAIN-THREAD setTimeout and iOS suspends those when the
              // app backgrounds, so on resume it fires immediately with the
              // pending analysis still open. Elapsed ≫ the window is a
              // suspended timer; elapsed ≈ the window is 12s of real search
              // that outlived its own `movetime` budget. The flag can miss a
              // suspension whose `visibilitychange` never landed in time;
              // the clock cannot.
              //
              // `budget` is carried because a stall on a budgeted search is a
              // different bug from a stall on an unbudgeted one — the budget
              // is enforced inside the engine's search loop, so a budgeted
              // search that overruns means the worker is not executing at all.
              const elapsedMs = Date.now() - startedAt;
              void logAppAudit({
                // Hidden: iOS froze this search with the page — not an engine
                // fault, so it must never reach Error Tracking.
                kind: this._hiddenDuringPending ? 'stockfish-analysis-suspended' : 'stockfish-analysis-stalled',
                category: 'subsystem',
                source: 'stockfishEngine._dispatchAnalysis',
                summary: `no bestmove in ${ANALYSIS_STALL_MS}ms — variant=${this.workerVariant ?? '?'} depth=${depth} budget=${budgetMs ?? 'none'} elapsed=${elapsedMs}ms hidden=${this._hiddenDuringPending} fen=${fen.slice(0, 40)}`,
              });
            }
          }, ANALYSIS_STALL_MS);
        }
      };
      this.worker?.addEventListener('message', readyHandler);
    });
  }

  /**
   * Signal the start of a genuinely NEW game — sends `ucinewgame`, clearing the
   * transposition table so stale entries from the previous game don't linger in
   * the (small, on iOS) hash. Cheap and safe between games.
   *
   * Do NOT call this per move: the whole point of NOT sending `ucinewgame` per
   * analysis (see `_dispatchAnalysis`) is to keep the table WARM within a game
   * so each search reuses the previous one's tree. Call it only when the board
   * resets to a fresh, unrelated game (new coach game, restart, review of a
   * different game).
   */
  newGame(): void {
    if (this.worker && this.isReady) {
      this.send('ucinewgame');
      this.send('isready');
    }
  }

  /** Held while a search that is not a read (the coach's move) owns the worker. */
  private _exclusive: Promise<void> | null = null;

  /** Take the worker for the coach's move. 🔒 CLAIMED FIRST, THEN WAITED FOR
   *  (iOS engine reads, 2026-10-20): it used to wait for "no read open" and
   *  only then claim — and on the asm engine a new read opened the instant the
   *  last one closed, so the coach's move waited out its full 8 s behind a
   *  stream of reads, then sent its `go` into a search in flight, timed out,
   *  and the ladder above it killed the worker (iPhone: 8 opponent errors and 12
   *  respawns in 21 moves). Now the claim lands first, so no new read opens; a
   *  background read in flight is set aside (it runs again after this search),
   *  and a hold's read is waited for. Bounded: a read stuck past its own
   *  recovery window never blocks the coach's move forever. */
  private async acquireExclusive(): Promise<() => void> {
    while (this._exclusive) {
      try { await this._exclusive; } catch { /* settles either way */ }
    }
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    this._exclusive = held;
    this.yieldInFlight();
    const deadline = Date.now() + EXCLUSIVE_WAIT_MS;
    while (this.pending && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 20));
    }
    return () => {
      if (this._exclusive === held) this._exclusive = null;
      release();
    };
  }

  /**
   * True while an analysis is in flight. Opportunistic background prewarming
   * (pondering on the student's clock) checks this so it YIELDS to real,
   * user-driven analyses instead of cancelling them — `analyzePosition` cancels
   * any in-flight search, so a prewarm that fired blindly could clobber a
   * live narration/eval request.
   */
  isBusy(): boolean {
    return this.pending !== null;
  }

  /**
   * Best move at `moveTimeMs`. `skill` (0–20) sets Stockfish Skill Level for
   * THIS call — the worker is a singleton and options persist, so we set it
   * EVERY call (default 20 = full strength) rather than trust prior state. This
   * makes strength explicit per-caller: an adaptive opponent passes its low
   * config skill; a best-move/hint caller gets full strength GUARANTEED, even
   * after an adaptive game lowered the engine (David 2026-07-24 — no silent
   * skill leak across callers).
   */
  async getBestMove(
    fen: string,
    moveTimeMs: number = 1000,
    skill: number = 20,
    /** THE OPPONENT'S STRENGTH, AS AN ELO, USING THE ENGINE'S OWN CALIBRATION.
     *
     *  David 2026-08-15: "I want them all."
     *
     *  Stockfish ships `UCI_LimitStrength` + `UCI_Elo` (1320-3190) — you tell it
     *  a rating and it plays that rating. Nothing in this app ever sent either
     *  one. Instead a rating was mapped onto `Skill Level` 0-20, a scale that is
     *  NOT Elo and never claimed to be, and CLAUDE.md records what that cost:
     *  "Skill Level is not Elo, and reading it as though it were is what handed
     *  a 1729 player an opponent around 2500."
     *
     *  That was patched by re-tuning the mapping. This removes the mapping: when
     *  a caller knows the Elo it wants, the engine is told the Elo. Skill Level
     *  stays as the fallback for callers that have no rating to give, and full
     *  strength still means `UCI_LimitStrength false` — a limited engine must
     *  never leak into a hint or a best-move lookup. */
    targetElo?: number,
  ): Promise<string> {
    const led = ledgerAsk('bestmove', fen, null, null, 'move');
    try {
      const move = await this._getBestMove(fen, moveTimeMs, skill, targetElo, led);
      ledgerDone(led, 'done');
      return move;
    } catch (err) {
      ledgerDone(led, 'error');
      throw err;
    }
  }

  private async _getBestMove(fen: string, moveTimeMs: number, skill: number, targetElo: number | undefined, led: EngineLedgerEntry): Promise<string> {
    await this.initialize();
    // 🔒 ONE SEARCH AT A TIME ON THE ONE WORKER (walk 2026-10-07). This search
    // used to go straight to the worker while a read was open, and the read
    // then took its lines (and its bestmove) as its own — the sign of a read
    // flipped, and the coach could play the READ's move instead of its own.
    // Wait for the open read to finish and hold the worker until this one does.
    const release = await this.acquireExclusive();
    ledgerStart(led);

    return new Promise<string>((resolve, reject) => {
      // 🔒 THE ENGINE MUST NEVER HANG (David 2026-09-07 freeze report).
      //
      // getBestMove used to be a bare promise that resolved ONLY on a `bestmove`
      // line — so a dead / hung worker (the iOS WebKit Web Worker death this file
      // documents throughout: memory / backgrounding, transient, any variant)
      // left it PENDING FOREVER. Unlike `analyzePosition`, this path registers no
      // `this.pending`, so the 30s `hardTimeout` → `recoverStuckAnalysis` backstop
      // never covered it. Every play surface that awaits it — `getCoachMove`
      // (OpeningPlayMode / endgame playout) — then froze: no coach move, board
      // locked, "can't move any pieces". The watchdog below closes that at the
      // SOURCE, so all callers are protected at once.
      const workerAtCall = this.worker;
      let settled = false;
      // Holder (not a bare `let`) so `handler` and the watchdog can reference the
      // timer id despite being defined before it is armed — a genuine forward ref.
      const timers: { watchdog?: ReturnType<typeof setTimeout> } = {};

      const handler = (event: MessageEvent<string>): void => {
        const match = /^bestmove (\S+)/.exec(event.data);
        // Another search's bestmove is not this one's answer (same rule as a read).
        if (match && match[1] !== '(none)' && !uciBelongsToSideToMove(fen, match[1])) return;
        if (match) {
          if (settled) return;
          settled = true;
          if (timers.watchdog) clearTimeout(timers.watchdog);
          workerAtCall?.removeEventListener('message', handler);
          release();
          resolve(match[1]);
        }
      };

      workerAtCall?.addEventListener('message', handler);
      // Set EVERY call: the worker is a singleton and options persist, so a
      // previous adaptive game must not leak strength into this one. Both
      // mechanisms are written every time — including the OFF state — so
      // whichever the caller chose, the other cannot be left armed.
      // An engine without the Elo cap (the iPhone's asm build) is limited by
      // the caller's Skill Level instead — never left at full strength.
      const eloCap = targetElo !== undefined && this.supportsOption('UCI_LimitStrength');
      if (eloCap) {
        this.send('setoption name UCI_LimitStrength value true');
        this.send(`setoption name UCI_Elo value ${limitStrengthElo(targetElo)}`);
        // Skill Level and UCI_Elo are independent limiters; leaving a low skill
        // armed underneath an Elo cap weakens the engine twice.
        this.send('setoption name Skill Level value 20');
      } else {
        if (this.supportsOption('UCI_LimitStrength')) this.send('setoption name UCI_LimitStrength value false');
        this.send(`setoption name Skill Level value ${Math.max(0, Math.min(20, Math.round(skill)))}`);
      }
      this.send(`position fen ${fen}`);
      this.send(`go movetime ${moveTimeMs}`);

      // The `go movetime` above bounds the SEARCH server-side, so a LIVE worker
      // of any variant returns `bestmove` by ~moveTimeMs plus message-delivery
      // latency. A timeout past that generous grace is a dead worker OR a
      // main thread that could not hear it (an iPhone busy rendering) — so it
      // is ASKED (`isready`): torn down only if it does not answer, and the
      // caller falls back either way instead of hanging.
      const timeoutMs = Math.max(moveTimeMs + 5_000, 8_000);
      timers.watchdog = setTimeout(() => {
        if (settled) return;
        settled = true;
        workerAtCall?.removeEventListener('message', handler);
        this.send('stop');
        // Asked while this search still holds the worker, so no read opens on
        // a dead one in between.
        void this.restartIfUnresponsive(`getBestMove: no bestmove in ${timeoutMs}ms`)
          .catch(() => false)
          .then(() => {
            release();
            reject(new Error(`getBestMove timed out after ${timeoutMs}ms`));
          });
      }, timeoutMs);
    });
  }

  /**
   * Queue an analysis request. Unlike `analyzePosition` (which cancels any
   * in-flight analysis), `queueAnalysis` serializes requests — each one waits
   * for the previous to finish before starting. Useful for background tasks
   * (e.g. coach analysis) that should not interfere with the analysis board.
   */
  queueAnalysis(fen: string, depth: number = 18): Promise<StockfishAnalysis> {
    return new Promise<StockfishAnalysis>((resolve, reject) => {
      this._queue.push({ fen, depth, resolve, reject });
      void this._drainQueue();
    });
  }

  private async _drainQueue(): Promise<void> {
    if (this._queueRunning) return;
    this._queueRunning = true;
    while (this._queue.length > 0) {
      const entry = this._queue.shift();
      if (!entry) break;
      try {
        const result = await this.analyzePosition(entry.fen, entry.depth);
        entry.resolve(result);
      } catch (err) {
        entry.reject(err instanceof Error ? err : new Error(String(err)));
      }
    }
    this._queueRunning = false;
  }

  stop(): void {
    if (this.worker && this.isReady) {
      if (this.pending) this.pending.stopSent = true;
      this.send('stop');
    }
  }

  /** Work the student is waiting on (the coach's move, a hold) takes the
   *  worker: a background read in flight is stopped and SET ASIDE — it settles
   *  as a yielded interrupt and runs again after, never with the shallow depth
   *  it had reached. A hold's own read is never set aside. */
  private yieldInFlight(): void {
    const p = this.pending;
    if (!p || p.held || p.yielded) return;
    p.yielded = true;
    this.stop();
  }

  /** Restart the worker ONLY if it does not answer (`isready` → `readyok`).
   *  A worker that answers is alive — slow, or busy with a search — and a
   *  restart would throw away a warm engine for a cold boot (iPhone 2026-10-20:
   *  12 forced respawns in a 21-move game, every one of a live, queued-up asm
   *  worker). A read in flight owns its own recovery (hard timeout / grace).
   *  Resolves true when it restarted. */
  async restartIfUnresponsive(reason: string, timeoutMs: number = PING_TIMEOUT_MS): Promise<boolean> {
    const worker = this.worker;
    if (!worker || !this.isReady || this.pending) return false;
    const answered = await new Promise<boolean>((resolve) => {
      const onMessage = (event: MessageEvent<string>): void => {
        if (event.data !== 'readyok') return;
        clearTimeout(timer);
        worker.removeEventListener('message', onMessage);
        resolve(true);
      };
      const timer = setTimeout(() => {
        worker.removeEventListener('message', onMessage);
        resolve(false);
      }, timeoutMs);
      worker.addEventListener('message', onMessage);
      this.send('isready');
    });
    if (answered || this.worker !== worker) return false;
    this.forceRestart(`${reason} (no answer to isready in ${timeoutMs}ms)`);
    return true;
  }

  /** A READ WITH A TIME BOUND, stopped `budgetMs` after its search starts —
   *  the depth it reached is what it returns (`searchedShort` marks the rest).
   *  Needed wherever a search runs under the question hold, since nothing else
   *  can run while it does: Learn's price deepened to depth 18 on two moves
   *  and searched 30 s (the hard timeout), and every read of the turn — and of
   *  the turns after it — queued behind it (Learn speed, 2026-10-20).
   *  The ONE budgeted search (`analyzeWithBudget` runs on it too): the budget
   *  and its grace arm when the search STARTS, never when it is asked for. */
  async analyzeBounded(
    fen: string,
    depth: number,
    options: Record<string, string | number> | undefined,
    budgetMs: number,
    bypassQuestionHold = false,
    signal?: AbortSignal,
  ): Promise<StockfishAnalysis> {
    // The budget is the engine's own clock (`movetime`), started by `go`; the
    // grace backstop arms there too, so a read that waited in line is never
    // judged dead for the wait (iOS engine reads 2026-10-20: the old timers
    // armed before the wait, so a queued read lost its budget and its `stop`
    // hit whichever search was running).
    let graceTimer: ReturnType<typeof setTimeout> | undefined;
    const onGo = (): void => {
      if (graceTimer) clearTimeout(graceTimer);
      const watched = this.pending;
      graceTimer = setTimeout(() => {
        if (watched && this.pending === watched) this.recoverStuckAnalysis('budget grace exceeded (engine not answering by its clock)');
      }, Math.max(0, budgetMs) + ANALYSIS_BUDGET_GRACE_MS);
    };
    try {
      return await this.analyzePosition(fen, depth, options, 'brain', { budgetMs, onGo, bypassQuestionHold, signal });
    } finally {
      if (graceTimer) clearTimeout(graceTimer);
    }
  }

  /**
   * Run `work` — what the student is waiting on: their question, or the price
   * of the move they just played — with this engine held: the search in
   * flight is stopped — it settles with the depth it reached, uncached — and
   * every background analysis that arrives meanwhile waits until the answer
   * is done. `work` gets an engine whose reads pass through the hold. The hold
   * is released however `work` ends.
   */
  async holdForQuestion<T>(work: (engine: { analyzePosition(fen: string, depth: number, options?: Record<string, string | number>, budgetMs?: number): Promise<StockfishAnalysis> }) => Promise<T>): Promise<T> {
    // 🔒 HOLDS TAKE TURNS (iOS engine reads, 2026-10-20). A second hold used to
    // overwrite the first and dispatch straight onto the worker — interrupting
    // the first hold's search (a question asked while the move's price was
    // searching came back with no price). Each hold now waits for the ones
    // before it; background reads wait for them all.
    const before = this._questionHold;
    let release!: () => void;
    const mine = new Promise<void>((r) => { release = r; });
    const tail = before ? before.then(() => mine, () => mine) : mine;
    this._questionHold = tail;
    try {
      if (before) { try { await before; } catch { /* settles either way */ } }
      // The background search in flight is SET ASIDE, not cut into an answer:
      // it runs again once the holds are done (`yieldInFlight`).
      this.yieldInFlight();
      // The question's own reads go THROUGH the hold, on this same warm engine —
      // no cold worker to spawn (the pool cost ~14s on a first question).
      const questionEngine = {
        analyzePosition: (fen: string, depth: number, options?: Record<string, string | number>, budgetMs?: number): Promise<StockfishAnalysis> =>
          (budgetMs !== undefined ? this.analyzeBounded(fen, depth, options, budgetMs, true) : this.analyzePosition(fen, depth, options, 'brain', { bypassQuestionHold: true })),
      };
      return await work(questionEngine);
    } finally {
      if (this._questionHold === tail) this._questionHold = null;
      release();
    }
  }

  /**
   * The student asked a question: every read still WAITING in the brain line
   * is stale (the surface already dropped the lines it was for), and the
   * search in flight stops. Waiting reads reject as interrupted when they
   * reach the front, so the question's own reads run next instead of after
   * all of them (Learn trace 2026-10-19: 13s behind the previous turn's work).
   */
  supersedeWaiting(): void {
    this._supersedeEpoch += 1;
    // The search cut short settles at the depth it reached — never cached
    // under the depth it asked for.
    if (this.pending) {
      this.pending.cacheFen = undefined;
      this.pending.cacheDepth = undefined;
    }
    this.stop();
  }

  /** True while a question holds the engine (tests + the audit read this). */
  isHeldForQuestion(): boolean {
    return this._questionHold !== null;
  }

  /**
   * WO-STOCKFISH-SWAP-AND-PERF (part 5): brain-facing budgeted eval.
   *
   * 1. Cache hit → return synchronously via a resolved promise.
   * 2. Cache miss → fire `analyzePosition` and start a budget timer.
   *    When the timer fires, send `stop` to Stockfish so it emits
   *    `bestmove` with whatever depth it reached. The engine's
   *    bestmove handler resolves the underlying promise normally —
   *    the budget just cuts the deepening search short.
   *
   * The budget intentionally affects the engine globally (any
   * concurrent analysis will be interrupted). Brain calls go through
   * here; UI eval calls (post-game review, hint system) keep
   * `analyzePosition` directly so they aren't budget-capped.
   */
  async analyzeWithBudget(
    fen: string,
    depth: number,
    budgetMs: number = 300,
    opts: { signal?: AbortSignal } = {},
  ): Promise<StockfishAnalysis> {
    const finished = finishedAnalysis(fen, depth);
    if (finished) return finished;
    const cached = stockfishCache.get(fen, depth, this.multiPvLines);
    if (cached) {
      void logAppAudit({
        kind: 'stockfish-cache-hit',
        category: 'subsystem',
        source: 'stockfishEngine.analyzeWithBudget',
        summary: `fen=${fen.slice(0, 30)}... depth=${depth}`,
      });
      return stampAsked(cached, depth);
    }
    // One budgeted attempt: force a bestmove at the budget, and if nothing
    // lands within the grace the (iOS) worker is dead → recover so the caller
    // doesn't hang (David 2026-06-16).
    // 🔒 THE BUDGET STARTS WHEN THE SEARCH STARTS, NOT WHEN IT IS ASKED FOR.
    //
    // Brain calls serialize on `_brainMutex`, so a budgeted call that arrives
    // behind another search WAITS before its `go` is ever sent. These timers
    // used to arm at call time: for two concurrent 2.5s calls (the review's
    // explore grades the position before AND after the student's move at
    // once) the second call's `stop()` fired into the FIRST search, and its
    // grace timer then force-restarted the worker under whichever search was
    // running — both rejected, the explore had no evals, and the engine never
    // replied to the student's move (prod audit 2026-09-07, EXPL red under
    // load). Arming on dispatch makes the budget mean what it says for every
    // caller, however many are queued.
    const runOnce = (): Promise<StockfishAnalysis> => this.analyzeBounded(fen, depth, undefined, budgetMs, false, opts.signal);
    // ONE RESTART PER DEATH (David's phone, 2026-10-18: ten "forced worker
    // respawn" in the same millisecond). Every queued call that saw the engine
    // die used to restart it — each restart killing the engine the previous
    // call had just respawned and failing the call running on it. A call
    // restarts only if nobody has restarted since it began; otherwise it just
    // retries on the engine that is already coming back.
    const genAtStart = this.restartGen;
    try {
      return await runOnce();
    } catch (err) {
      // A deliberate prefetch drop is not a failure — don't retry it. Nor is
      // an interrupt: a newer request took a LIVE engine.
      if (err instanceof PrefetchDroppedError || err instanceof AnalysisInterruptedError || err instanceof EngineUnavailableError) throw err;
      if (this.restartGen !== genAtStart) return await runOnce();
      // Worker died (the grace timer just reset it). Retry ONCE on a FRESH
      // worker — the asm engine analyzes any position fine when alive (David
      // 2026-07-04 node repro), so a respawn recovers instead of failing the
      // grounding (calc/narration) to a cold timeout. This is the direct
      // self-heal for every budgeted grounding caller, not just via ponder.
      this.forceRestart(`analyzeWithBudget retry-on-death: ${err instanceof Error ? err.message.slice(0, 80) : String(err).slice(0, 80)}`);
      return await runOnce();
    }
  }

  destroy(): void {
    this.endStartInProgress();
    this.stop();
    // Reject the currently running analysis, if any
    if (this.pending) {
      if (this.pending.hardTimeout) clearTimeout(this.pending.hardTimeout);
      this.pending.reject(new Error('Engine destroyed'));
      this.pending = null;
    }
    // Reject all queued analyses
    for (const entry of this._queue) {
      entry.reject(new Error('Engine destroyed'));
    }
    this._queue = [];
    this._queueRunning = false;
    this.worker?.terminate();
    this.worker = null;
    this.isReady = false;
    this.initPromise = null;
    this.setStatus('idle');
  }

  onAnalysis(handler: StockfishMessageHandler): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  /** In-flight `eval` capture, or null. One at a time: the command is cheap
   *  (a static evaluation, no search) and serializing keeps its output from
   *  interleaving with another position's. */
  private evalCapture: {
    lines: string[];
    resolve: (raw: string) => void;
    timer: ReturnType<typeof setTimeout> | null;
  } | null = null;

  /**
   * Stockfish's per-piece contribution table for a position.
   *
   * David 2026-08-15: the biggest untapped source is not a second engine, it is
   * this command in the one already shipped. It answers "which piece is doing
   * the work and which is asleep" with a NUMBER, replacing the hand-written
   * heuristics that shipped a false outpost claim.
   *
   * Static — no search — so it is far cheaper than an analysis and safe on the
   * move path. Returns '' on timeout or when the engine is not ready, and every
   * caller treats '' as "no read" rather than as an empty board.
   */
  /** WIDEN THE CANDIDATE FAN — MultiPV is a spin up to 256 and we ship 3.
   *
   *  Three lines answer "is there one move or several"; a wide fan answers "of
   *  everything I could play, which ones hold?", which is the question a review
   *  is actually for. Live stays narrow (every extra line is search time on the
   *  move path); review widens, because the student is already waiting.
   *
   *  Persists on the singleton, so callers that widen MUST narrow again — the
   *  same leak rule as strength. */
  setMultiPv(lines: number): void {
    if (!this.isReady || !this.worker) return;
    const n = Math.max(1, Math.min(256, Math.round(lines)));
    this.send(`setoption name MultiPV value ${n}`);
    this.multiPvLines = n;
  }

  async evalBoard(fen: string, timeoutMs = 2500): Promise<string> {
    if (!this.isReady || !this.worker) return '';
    // Never interleave two captures; the second would collect the first's tail.
    if (this.evalCapture) return '';
    return new Promise<string>((resolve) => {
      const cap = {
        lines: [] as string[],
        resolve,
        timer: setTimeout(() => {
          if (this.evalCapture === cap) this.evalCapture = null;
          resolve('');
        }, timeoutMs),
      };
      this.evalCapture = cap;
      this.send(`position fen ${fen}`);
      this.send('eval');
    });
  }

  private send(command: string): void {
    this.worker?.postMessage(command);
  }

  /** Surface an `error:`-prefixed UCI line from the worker (the lila
   *  bridge's failure channel) to the audit stream, and fail any in-flight
   *  analysis so the eval bar doesn't hang stuck at 0.0. This is the
   *  diagnostic that screens a dead engine to David (2026-06-15). */
  private surfaceWorkerError(line: string): void {
    void logAppAudit({
      kind: 'stockfish-error',
      category: 'subsystem',
      source: 'stockfishEngine.worker',
      summary: `engine error (variant=${this.workerVariant ?? '?'}): ${line.slice(0, 200)}`,
    });
    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      if (p.hardTimeout) clearTimeout(p.hardTimeout);
      p.reject(new Error(line.slice(0, 200)));
    }
  }

  /** A line that belonged to another search reached the open read. Counted,
   *  and logged once per read, so a crossed read is a measured event (D9). */
  private noteForeign(kind: 'info' | 'bestmove', uci: string): void {
    const p = this.pending;
    if (!p) return;
    p.foreign = (p.foreign ?? 0) + 1;
    if (p.foreign === 1 || kind === 'bestmove') {
      void logAppAudit({
        kind: 'stockfish-foreign-line',
        category: 'subsystem',
        source: 'stockfishEngine.handleMessage',
        summary: `${kind} ${uci} is not a move of the side to move in fen=${p.fen.slice(0, 60)} — ignored (${p.foreign} so far)`,
      });
    }
  }

  private handleMessage(data: string): void {
    if (!this.pending || !this._analysisStarted) return;

    // Parse info lines (MultiPV)
    const infoMatch = /^info /.exec(data);
    if (infoMatch) {
      const multipvMatch = /multipv (\d+)/.exec(data);
      const depthMatch = /depth (\d+)/.exec(data);
      const scoreMatch = /score (cp|mate) (-?\d+)/.exec(data);
      const pvMatch = / pv (.+)$/.exec(data);

      if (multipvMatch && depthMatch && scoreMatch && pvMatch) {
        const rank = parseInt(multipvMatch[1]);
        const depth = parseInt(depthMatch[1]);
        const scoreType = scoreMatch[1];
        const scoreValue = parseInt(scoreMatch[2]);
        const moves = pvMatch[1].trim().split(' ');
        // Another search's line (the other side to move) is never this read's.
        if (!uciBelongsToSideToMove(this.pending.fen, moves[0] ?? '')) {
          this.noteForeign('info', moves[0] ?? '');
          return;
        }

        this.pending.depth = depth;

        // ── EVERYTHING ELSE THE LINE CARRIES ───────────────────────────────
        //
        // David 2026-08-15: "the computer should see everything that Stockfish
        // does". It saw four fields of thirteen — `multipv`, `depth`, `score`,
        // `pv` — and dropped the rest on the floor at this exact spot, every
        // info line, for the life of the app. `nodesPerSecond` was even
        // declared on the result type and hardcoded to 0 downstream: a field
        // that existed and was never once populated.
        //
        // All of it rides info lines already being read, so this costs nothing
        // — no extra search, no extra round trip, just stopping the discard.
        const wdlMatch = /wdl (\d+) (\d+) (\d+)/.exec(data);
        const seldepthMatch = /seldepth (\d+)/.exec(data);
        const boundMatch = /score (?:cp|mate) -?\d+ (lowerbound|upperbound)/.exec(data);
        const nodesMatch = /nodes (\d+)/.exec(data);
        const npsMatch = /nps (\d+)/.exec(data);
        const timeMatch = / time (\d+)/.exec(data);
        const hashfullMatch = /hashfull (\d+)/.exec(data);

        if (nodesMatch) this.pending.nodes = parseInt(nodesMatch[1]);
        if (npsMatch) this.pending.nps = parseInt(npsMatch[1]);
        if (timeMatch) this.pending.timeMs = parseInt(timeMatch[1]);
        if (hashfullMatch) this.pending.hashfull = parseInt(hashfullMatch[1]);

        const line: AnalysisLine = {
          rank,
          evaluation: scoreType === 'cp' ? scoreValue : mateEvalFor(scoreValue),
          moves,
          mate: scoreType === 'mate' ? scoreValue : null,
          wdl: wdlMatch
            ? { win: parseInt(wdlMatch[1]), draw: parseInt(wdlMatch[2]), loss: parseInt(wdlMatch[3]) }
            : null,
          seldepth: seldepthMatch ? parseInt(seldepthMatch[1]) : null,
          bound: boundMatch ? (boundMatch[1] === 'lowerbound' ? 'lower' : 'upper') : null,
          depth,
        };

        // A BOUNDED SCORE IS NOT A VERDICT (Learn walk 2026-10-02, 41…Rg2:
        // "There's a forced mate here" where depth 26 finds +8 and no mate).
        // A time-boxed search stopped mid-iteration can leave an aspiration
        // fail-high ("score mate 9 lowerbound") as its last word for a line;
        // stored over the last exact score, it reads as a proven mate. Keep
        // the exact score the line already has.
        const prior = this.pending.lines.get(rank);
        if (!(line.bound && prior && !prior.bound)) this.pending.lines.set(rank, line);
        if (rank === 1 && !line.bound) (this.pending.bestByDepth ??= new Map()).set(depth, moves);
      }
    }

    // Best move signal
    const bestMoveMatch = /^bestmove (\S+)/.exec(data);
    // A bestmove from another search ends THAT search, not this read: keep
    // waiting for this read's own (the queued `go` runs next).
    if (bestMoveMatch && bestMoveMatch[1] !== '(none)' && !uciBelongsToSideToMove(this.pending.fen, bestMoveMatch[1])) {
      this.noteForeign('bestmove', bestMoveMatch[1]);
      return;
    }
    if (bestMoveMatch && this.pending.yielded) {
      // Set aside for the coach's move or a hold: its search was stopped short,
      // so this bestmove is not an answer — the read runs again after them.
      const p = this.pending;
      this.pending = null;
      if (p.hardTimeout) clearTimeout(p.hardTimeout);
      p.reject(new AnalysisInterruptedError(true));
      return;
    }
    if (bestMoveMatch) {
      const bestMove = bestMoveMatch[1];
      const topLines = Array.from(this.pending.lines.values())
        .sort((a, b) => a.rank - b.rank);

      // Cast to include undefined — TypeScript omits it without noUncheckedIndexedAccess
      const primaryLine = topLines[0] as AnalysisLine | undefined;
      // Stockfish returns score from side-to-move's perspective; normalize to white's perspective
      const flip = this.pending.blackToMove ? -1 : 1;
      const evaluation = (primaryLine?.evaluation ?? 0) * flip;
      const isMate = primaryLine?.mate !== null && primaryLine?.mate !== undefined;
      const mateIn = primaryLine?.mate !== null && primaryLine?.mate !== undefined
        ? primaryLine.mate * flip
        : null;

      // Normalize all lines to white's perspective
      //
      // 🔒 WDL FLIPS BY SWAPPING WIN AND LOSS, NOT BY NEGATING. The score is a
      // signed number so `* flip` is right for it; win/draw/loss are three
      // probabilities that always sum to 1000, and multiplying them by -1 would
      // be meaningless. Black's 700-win read IS white's 700-LOSS read, so the
      // two ends trade places and the draw share — which belongs to neither
      // side — stays exactly where it is.
      const finalDepth = topLines[0]?.depth ?? this.pending.depth;
      const earlier = earlierLine(this.pending.bestByDepth, finalDepth);
      const normalizedLines = topLines.map((line) => ({
        ...line,
        ...(line.rank === 1 && earlier ? { earlier } : {}),
        evaluation: line.evaluation * flip,
        mate: line.mate !== null ? line.mate * flip : null,
        wdl: line.wdl
          ? (this.pending?.blackToMove
            ? { win: line.wdl.loss, draw: line.wdl.draw, loss: line.wdl.win }
            : line.wdl)
          : null,
      }));

      const analysis: StockfishAnalysis = stampAsked({
        bestMove,
        evaluation,
        isMate,
        mateIn,
        depth: this.pending.depth,
        topLines: normalizedLines,
        // WAS HARDCODED 0 — a declared field nothing ever populated, for the
        // life of the app. The engine reports `nps` on every info line.
        nodesPerSecond: this.pending.nps ?? 0,
        wdl: normalizedLines[0]?.wdl ?? null,
        seldepth: normalizedLines[0]?.seldepth ?? null,
        nodes: this.pending.nodes ?? null,
        timeMs: this.pending.timeMs ?? null,
        hashfull: this.pending.hashfull ?? null,
      }, this.pending.askedDepth);

      // CACHED UNDER THE DEPTH THE SEARCH REACHED, never the depth it was asked
      // for (#2 root cause 4, 2026-10-20): a budget `stop()` ends a depth-14 ask
      // at depth 6, and filed as depth 14 that read later answered the record's
      // own depth-14 ask — Kg5's 115 came from two cut-short reads. A shallow
      // read can now only answer asks at or below what it actually searched.
      stockfishCache.noteSearched(analysis, this.pending.multiPv);
      if (this.pending.cacheFen !== undefined && this.pending.cacheDepth !== undefined) {
        const reached = Math.min(this.pending.cacheDepth, this.pending.depth || 0);
        if (reached > 0) stockfishCache.set(this.pending.cacheFen, reached, analysis, this.pending.multiPv);
        // THE SLOW ENGINE'S CEILING (iOS engine reads, 2026-10-20). A search
        // that ended on the VARIANT's own clock — no shorter caller budget, no
        // `stop` — is as deep as this engine reads in one go: asking again for
        // the depth it missed runs the same clock to the same depth. So it
        // answers asks of this board up to the depth it was asked for, its
        // lines stamped short of any deeper ask (`stampAsked`). A caller-cut
        // read never does (#2 root cause 4 stands: a budget-cut depth 6 is not
        // what a depth-14 ask would get here).
        if (reached > 0 && reached < this.pending.cacheDepth && this.pending.onVariantClock && !this.pending.stopSent) {
          stockfishCache.set(this.pending.cacheFen, this.pending.cacheDepth, analysis, this.pending.multiPv);
        }
        // A READ THE REVIEW CAN REUSE (2026-12-06): an unrestricted search that
        // REACHED the reuse depth is filed in the position cache, so the game's
        // review reads it instead of searching the board again.
        if (reached >= REVIEW_REUSE_DEPTH) {
          const top = analysis.topLines[0] as AnalysisLine | undefined;
          const entry = { fen: this.pending.cacheFen, evaluation: analysis.evaluation, depth: reached, bestMove: analysis.bestMove || null, pv: top?.moves ?? [], earlier: top?.earlier?.moves ?? null };
          void import('./positionEvalCache').then((m) => m.storePositionEvals([entry])).catch(() => undefined);
        }
      }

      if (this.pending.hardTimeout) clearTimeout(this.pending.hardTimeout);
      this.pending.resolve(analysis);
      this.pending = null;

      this.messageHandlers.forEach((h) => h(analysis));
    }
  }

  /** App-resume recovery (David 2026-06-16: freeze after backgrounding the iOS
   *  app, then re-entering). iOS suspends/kills the Web Worker when the app is
   *  backgrounded — but the resolved `initPromise` makes `initialize()` think
   *  we're still ready, so the next analyze (which the coach AWAITS for its
   *  grounded answers) hangs FOREVER on a dead worker → frozen UI. On resume,
   *  hard-reset: reject any pending analysis so no caller hangs, drop the dead
   *  worker, and clear the init state so the next analyze spawns a FRESH
   *  worker. Idempotent + safe to call on every foreground. */
  handleAppResume(): void {
    this.endStartInProgress();
    if (this.pending) {
      if (this.pending.hardTimeout) clearTimeout(this.pending.hardTimeout);
      try { this.pending.reject(new Error('engine reset on app resume')); } catch { /* ignore */ }
      this.pending = null;
    }
    try { this.worker?.terminate(); } catch { /* already gone */ }
    this.worker = null;
    this.isReady = false;
    this.initPromise = null;
    this._permanentlyUnavailable = false;
    this._crashRetries = 0;
    this._initFailedAt = null;
  }
}

// Singleton
export const stockfishEngine = new StockfishEngine();

// App-resume recovery — when the app returns to the foreground, the iOS
// WebView's Web Worker may have been killed while backgrounded; the stale
// resolved initPromise would otherwise hang the next analysis (and the coach
// that awaits it) → frozen. visibilitychange fires on foreground in the
// Capacitor WKWebView, so reset the engine then; the next analyze respawns.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      stockfishEngine.handleAppResume();
    }
  });
}
