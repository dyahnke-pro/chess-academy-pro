/**
 * masterPlayLookup
 * ----------------
 * Resolves master-play statistics for a given FEN. The single source
 * of truth that the watcher, pre-injection, and LLM tool path all
 * route through.
 *
 * Resolution order:
 *
 *   1. In-memory cache (sync) — `masterPlayCache.get(fen)`.
 *   2. Local extended DB (async after first lazy-load) —
 *      `public/data/openings-masters-db.json`. Built offline by
 *      `scripts/enrich-openings-db.mjs` from the Lichess masters
 *      explorer. Sparse: `{ san, games }` per move. Served as a
 *      static asset (not bundled into JS) and fetched on first
 *      use, then cached in memory. Tolerates missing / empty file
 *      (fall through cleanly to live).
 *   3. Live Lichess (async) — `lichessExplorerService.fetchLichessExplorer`
 *      with `source: 'masters'`. Only fired when:
 *        - local missed, AND
 *        - `navigator.onLine === true`, AND
 *        - `opts.localOnly !== true`.
 *      Lichess's circuit breaker + 8s timeout still apply.
 *   4. Both miss / offline / live failed → returns
 *      `{ source: 'none', totalGames: 0, moves: [] }`. Never null.
 *
 * In-flight dedup: two concurrent callers asking for the same FEN
 * share one promise via `masterPlayCache.setInFlight(...)`. The
 * watcher's look-ahead prefetch and the LLM tool's just-in-time call
 * converge.
 *
 * Emits `master-play-lookup` audit events for the resolver call (not
 * for prefetches — the watcher has its own `master-play-prefetch`).
 *
 * G3 contract: this function never returns invented data. When both
 * sources miss, source is `'none'` and `moves` is empty. The brain
 * sees that and either says-so to the user or stays silent on
 * grounded claims.
 */

import { Chess } from 'chess.js';
import { masterPlayCache, positionFen } from './masterPlayCache';
import type {
  MasterPlayMove,
  MasterPlayResult,
  MasterPlayTopGame,
} from './masterPlayTypes';
import { fetchLichessExplorer, lichessCoolingDown } from './lichessExplorerService';
import {
  readPersistedMasterPlay,
  writePersistedMasterPlay,
} from './masterPlayPersistence';
import { logAppAudit } from './appAuditor';
import { loadDataJson } from './dataFile';
import { continuationMovesSync, ensureContinuationsLoaded } from './mastersContinuation';
import type { LichessExplorerResult } from '../types';

/** Sparse local-DB shape produced by `scripts/enrich-openings-db.mjs`.
 *  Each position maps to a list of moves with at minimum `san` +
 *  `games`. Fixtures may include richer fields; we surface whatever
 *  is present and zero the rest. */
export interface LocalDbMove {
  san: string;
  uci?: string;
  games: number;
  white?: number;
  draws?: number;
  black?: number;
  averageRating?: number;
}

interface LocalDbRichEntry {
  totalGames?: number;
  moves: LocalDbMove[];
  topGames?: MasterPlayTopGame[];
}

/** Two shapes accepted, in order of preference:
 *   1. `{ positions: { [fen]: LocalDbMove[] } }`  — enrich-openings-db.mjs output
 *   2. `{ [fen]: { totalGames, moves: LocalDbMove[], topGames? } }` — richer test fixture form
 *  Anything else (empty `{}`, `[]`, malformed, or 3-byte placeholder)
 *  is treated as universal local-miss. */
type LocalDb =
  | { positions: Record<string, LocalDbMove[]> }
  | Record<string, LocalDbRichEntry>;

/** Audit trigger label. The watcher emits its own `master-play-prefetch`
 *  events with these labels; the lookup re-uses the same vocabulary
 *  when called from non-prefetch paths so audit-stream filters work
 *  uniformly. */
export type LookupTrigger =
  | 'pre-injection'
  | 'llm-tool-call'
  | 'watcher-current'
  | 'watcher-lookahead'
  | 'watcher-walkthrough-preload'
  | 'manual'
  | 'book-departure'
  | 'opening-story';

interface LookupOptions {
  /** Who is asking? Goes to the audit event. */
  triggeredBy: LookupTrigger;
  /** Surface name (e.g. `/coach/chat`). Goes to the audit event. */
  surface?: string;
  /** Session correlator. Goes to the audit event. */
  sessionId?: string;
  /** Skip the live Lichess fallback. Watcher's look-ahead may use
   *  this knob to keep prefetches free; pre-injection / tool call
   *  always lets the live path run. */
  localOnly?: boolean;
  /** Skip the 37 MB local masters file — memory cache → saved lookups on the
   *  device → live explorer only. Learn uses this: a phone parsing the whole
   *  file to answer "did this move leave book" is the memory spike that kills
   *  iOS apps (David 2026-09-24). */
  skipLocalDb?: boolean;
  /** Test-only — inject a synthetic local DB without touching the
   *  bundled `public/data/openings-masters-db.json`. Production code
   *  never passes this. */
  __testLocalDb?: LocalDb;
}

// ─── Local-DB lazy load ────────────────────────────────────────────

/** Public-path of the static masters DB asset. Vite copies
 *  `public/` to the build root verbatim; this URL is served by the
 *  same origin as the SPA. Keeping the file out of the JS bundle is
 *  critical — the masters DB is ~36 MB and would otherwise be
 *  inlined into `index.js`, blowing past the PWA precache limit and
 *  causing every cold-load to download the whole file. With this
 *  fetch-on-demand pattern the coach grounding pipeline pays for it
 *  only when a master-play lookup actually fires, and the browser
 *  HTTP cache holds it across reloads. */
const MASTERS_DB_URL = '/data/openings-masters-db.json';

let localDbCache: LocalDb | null | undefined;
let localDbInflight: Promise<LocalDb | null> | null = null;
/** When a load came back empty (offline on the native app's first use — the
 *  file now downloads once instead of shipping inside the app), try again
 *  after this long rather than never again this session. */
const LOCAL_DB_RETRY_MS = 60_000;
let localDbMissAt = 0;

/** Positions the LIVE explorer answered with zero master games. The result is
 *  collapsed to `source: 'none'` for the claim validator, which made a real
 *  "masters never reached this" indistinguishable from "never looked up" — so
 *  the cached readers could never say out of book. Kept here, beside the
 *  answer, so `masterMovesCachedSync` returns `[]` for exactly these. */
const confirmedEmpty = new Set<string>();

async function getLocalDb(): Promise<LocalDb | null> {
  if (localDbCache === null && Date.now() - localDbMissAt > LOCAL_DB_RETRY_MS) localDbCache = undefined;
  if (localDbCache !== undefined) return localDbCache;
  if (localDbInflight) return localDbInflight;
  localDbInflight = (async () => {
    try {
      // In SSR / non-browser test env, `fetch` may be missing — bail
      // to "no local data" (live fallback handles it).
      if (typeof fetch !== 'function') {
        localDbCache = null;
        return null;
      }
      // Web: same-origin fetch. Native: kept copy → app bundle → web origin
      // (downloaded once, ~3.5 MB compressed, then kept) — see dataFile.ts.
      const raw = await loadDataJson(MASTERS_DB_URL);
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const obj = raw as Record<string, unknown>;
        // Detect the "empty placeholder" case.
        if (Object.keys(obj).length === 0) {
          localDbCache = null;
          return null;
        }
        localDbCache = obj as LocalDb;
        return localDbCache;
      }
      localDbCache = null;
      return null;
    } catch {
      // Network error / parse error / missing file. Treat as "no
      // local data" — every lookup falls through to live. Silent:
      // this is the expected steady state when offline or when the
      // file isn't deployed yet.
      localDbCache = null;
      return null;
    } finally {
      if (localDbCache === null) localDbMissAt = Date.now();
      localDbInflight = null;
    }
  })();
  return localDbInflight;
}

/** Whether the local masters DB is in memory now (never starts a load). */
export function mastersDbLoaded(): boolean {
  return !!localDbCache;
}

/** The positions the live explorer answered with zero master games, so a
 *  second thread's copy reads them as this one does (`boardReadData`). */
export function confirmedEmptyPositions(): string[] {
  return [...confirmedEmpty];
}
export function addConfirmedEmpty(keys: readonly string[]): void {
  for (const k of keys) confirmedEmpty.add(k);
}

/** Test-only — reset the lazy-load cache. */
export function __resetLocalDbForTests(): void {
  localDbCache = undefined;
  localDbInflight = null;
  localDbMissAt = 0;
}

/** Warm the local masters DB so mastersMovesSync can read it synchronously
 *  during the (sync) review segment build. No-op cost after the first call. */
export async function ensureMastersDbLoaded(): Promise<void> {
  await getLocalDb();
  await ensureContinuationsLoaded();
}

/** Sync masters moves at a position — the review's opening-plan BACKUP source
 *  (David 2026-07-23: "master DB should be the backup"). Returns null when the
 *  DB isn't loaded (call ensureMastersDbLoaded first) or the position isn't in
 *  it. Reuses the already-loaded cache — no second copy of the 37MB file. */
export function mastersMovesSync(fen: string): LocalDbMove[] | null {
  if (!localDbCache) return null;
  const hit = readLocal(localDbCache, fen);
  // THE BOOK FIRST, THEN THE CONTINUATIONS (`mastersContinuation`): where the
  // file ends, recent master games between 2500s go on.
  return hit && hit.moves.length > 0 ? hit.moves : continuationMovesSync(fen);
}

/** A MOVE THE MASTERS PLAY HERE: one in twenty or more of 200+ master games
 *  on this board choose `san` (1.c4 is 7% of the opening move). Such a move is never graded down over a shallow
 *  read's few centipawns (bc8, QVw89_6fh2Y#240: 1.c4 was called "toothless",
 *  "autopilot" and "half a pawn" worse than 1.e4 off a depth-12 read; at
 *  depth 20 the gap is a fifth of a pawn). From what is in memory only. */
export function respectedMasterMove(fen: string, san: string): boolean {
  const book = mastersMovesSync(fen);
  if (!book || book.length === 0) return false;
  const total = book.reduce((n, m) => n + m.games, 0);
  const hit = book.find((m) => m.san === san);
  return total >= 200 && !!hit && hit.games * 20 >= total;
}

/** In book here, from what is ALREADY IN MEMORY: true / false, or null when
 *  nothing is loaded yet to say. A caller that stays quiet out of book must
 *  treat null as "don't know" — the replay of 2026-10-19 heard "commit the
 *  pawn last — a knight move now" after 1.e4 c5, because a cold cache read
 *  as "out of book". */
export function inBookCachedSync(fen: string, minGames: number): boolean | null {
  const known = masterMovesCachedSync(fen);
  if (known) return known.some((m) => m.games >= minGames);
  // A miss in the local file is NOT "out of book": the file stops ~15 plies
  // into the popular lines (1.e4 c5 … Be3 e5 Nb3 Be6 f3 is its last Najdorf
  // position), so a deeper theory position read as out of book whenever some
  // other surface had loaded it. Only a live answer of zero games says so.
  return null;
}

/** The masters moves at a position from whatever is ALREADY IN MEMORY — the
 *  lookup cache (live answers, saved answers) first, then the local file if
 *  some other surface loaded it. Never fetches. `null` = unknown here (not yet
 *  looked up, or the lookup had no source); `[]` = the live explorer answered
 *  and masters never reached this position. */
export function masterMovesCachedSync(fen: string): LocalDbMove[] | null {
  const hit = masterPlayCache.get(fen);
  // Out of book only while the live answer itself is still cached: the set
  // never outlives the cache entry it describes.
  if (hit && hit.source === 'none' && confirmedEmpty.has(positionFen(fen))) return [];
  if (hit && hit.source !== 'none') return hit.moves.map((m) => ({ san: m.san, games: m.games, white: m.white, draws: m.draws, black: m.black }));
  return mastersMovesSync(fen);
}

/** Test seam — inject a masters DB directly (node/test has no fetch). */
export function __setLocalDbForTests(db: LocalDb | null): void {
  localDbCache = db;
  localDbInflight = null;
  localDbMissAt = db === null ? Number.MAX_SAFE_INTEGER : 0;
}

// ─── Resolver ──────────────────────────────────────────────────────


function readLocal(
  db: LocalDb,
  fen: string,
): { moves: LocalDbMove[]; topGames?: MasterPlayTopGame[] } | null {
  const key = positionFen(fen);
  if ('positions' in db && db.positions && typeof db.positions === 'object') {
    const hit = (db as { positions: Record<string, LocalDbMove[]> }).positions[key];
    return Array.isArray(hit) && hit.length > 0 ? { moves: hit } : null;
  }
  const richHit = (db as Record<string, LocalDbRichEntry>)[key];
  if (richHit && Array.isArray(richHit.moves) && richHit.moves.length > 0) {
    return { moves: richHit.moves, topGames: richHit.topGames };
  }
  return null;
}

function buildResultFromLocal(
  fen: string,
  entry: { moves: LocalDbMove[]; topGames?: MasterPlayTopGame[] },
): MasterPlayResult {
  const sorted = [...entry.moves].sort((a, b) => b.games - a.games);
  const totalGames = sorted.reduce((sum, m) => sum + (m.games || 0), 0);
  const out: MasterPlayMove[] = sorted.map((m) => {
    const games = m.games || 0;
    const white = m.white ?? 0;
    const draws = m.draws ?? 0;
    const black = m.black ?? 0;
    const ratedGames = white + draws + black;
    const safe = ratedGames > 0 ? ratedGames : games;
    return {
      san: m.san,
      uci: m.uci,
      games,
      white,
      draws,
      black,
      whitePct: safe > 0 && ratedGames > 0 ? white / safe : 0,
      drawPct: safe > 0 && ratedGames > 0 ? draws / safe : 0,
      blackPct: safe > 0 && ratedGames > 0 ? black / safe : 0,
      averageRating: m.averageRating,
    };
  });
  return {
    fen: positionFen(fen),
    totalGames,
    moves: out,
    source: 'local',
    topGames: entry.topGames,
  };
}

function buildResultFromLichess(
  fen: string,
  payload: LichessExplorerResult,
): MasterPlayResult {
  const moves = payload.moves ?? [];
  const sorted = [...moves].sort((a, b) => {
    const ag = (a.white ?? 0) + (a.draws ?? 0) + (a.black ?? 0);
    const bg = (b.white ?? 0) + (b.draws ?? 0) + (b.black ?? 0);
    return bg - ag;
  });
  let totalGames = 0;
  const out: MasterPlayMove[] = sorted.map((m) => {
    const white = m.white ?? 0;
    const draws = m.draws ?? 0;
    const black = m.black ?? 0;
    const games = white + draws + black;
    totalGames += games;
    return {
      san: m.san,
      uci: m.uci,
      games,
      white,
      draws,
      black,
      whitePct: games > 0 ? white / games : 0,
      drawPct: games > 0 ? draws / games : 0,
      blackPct: games > 0 ? black / games : 0,
      averageRating: typeof m.averageRating === 'number' ? m.averageRating : undefined,
    };
  });
  const topGames: MasterPlayTopGame[] | undefined = Array.isArray(payload.topGames)
    ? payload.topGames.map((g) => ({
        id: g.id,
        white: g.white?.name,
        black: g.black?.name,
        whiteRating: g.white?.rating,
        blackRating: g.black?.rating,
        year: typeof g.year === 'number' ? g.year : undefined,
        month: g.month,
        // Lichess returns winner: 'white' | 'black' | null. null === draw.
        result:
          g.winner === 'white'
            ? '1-0'
            : g.winner === 'black'
              ? '0-1'
              : '1/2-1/2',
      }))
    : undefined;
  // An empty Lichess response — moves:[], totalGames:0 — carries no
  // grounded data, so callers must be able to distinguish it from a
  // successful response with statistics. Collapse to source:'none' so
  // the claim validator's "no chess claims allowed" branch fires
  // uniformly whether the source missed locally, missed live, or
  // returned an empty live response.
  if (out.length === 0 && totalGames === 0) {
    return { fen: positionFen(fen), totalGames: 0, moves: [], source: 'none' };
  }
  return {
    fen: positionFen(fen),
    totalGames,
    moves: out,
    source: 'lichess-live',
    topGames: topGames && topGames.length > 0 ? topGames : undefined,
  };
}

/** No master data for this position — the honest answer when a lookup misses
 *  or does not arrive in time. */
export function emptyResult(fen: string): MasterPlayResult {
  return { fen: positionFen(fen), totalGames: 0, moves: [], source: 'none' };
}

function emitLookupAudit(
  fen: string,
  result: MasterPlayResult,
  latencyMs: number,
  opts: LookupOptions,
): void {
  void logAppAudit({
    kind: 'master-play-lookup',
    category: 'subsystem',
    source: 'masterPlayLookup.lookupMasterPlay',
    summary: `fen=${positionFen(fen).slice(0, 40)}… source=${result.source} moves=${result.moves.length} games=${result.totalGames} latency=${latencyMs}ms trigger=${opts.triggeredBy}`,
    details: JSON.stringify({
      fen: positionFen(fen),
      source: result.source,
      moveCount: result.moves.length,
      totalGames: result.totalGames,
      latencyMs,
      triggeredBy: opts.triggeredBy,
      surface: opts.surface,
      sessionId: opts.sessionId,
    }),
  });
}

/**
 * Resolve master-play statistics for a position. Always returns a
 * `MasterPlayResult` — never null. `source: 'none'` means both
 * sources missed (or the device is offline AND local missed).
 *
 * Idempotent: repeat callers within the cache TTL get the cached
 * value at zero network cost.
 */
export async function lookupMasterPlay(
  fen: string,
  opts: LookupOptions,
): Promise<MasterPlayResult> {
  const started = Date.now();
  const key = positionFen(fen);

  // 1. Cache hit?
  const cached = masterPlayCache.get(key);
  if (cached) {
    emitLookupAudit(key, cached, Date.now() - started, opts);
    return cached;
  }

  // 2. In-flight? Share the promise.
  const inflight = masterPlayCache.awaitInFlight(key);
  if (inflight) {
    const settled = await inflight;
    emitLookupAudit(key, settled, Date.now() - started, opts);
    return settled;
  }

  // 3. New lookup. Build a promise, register it for dedup, then
  //    resolve from local → live → none.
  // Set when no source answered: the result is returned but not cached.
  const unanswered = new WeakSet<MasterPlayResult>();
  const promise = (async (): Promise<MasterPlayResult> => {
    const db = opts.__testLocalDb ?? (opts.skipLocalDb ? null : await getLocalDb());
    if (db) {
      const localMoves = readLocal(db, key);
      if (localMoves) {
        return buildResultFromLocal(key, localMoves);
      }
    }
    // Durable Dexie cache of prior LIVE results (master stats are
    // immutable). A hit here serves the position from disk at ZERO edge
    // cost — the whole point is to stop re-fetching the same positions
    // from /api/lichess-explorer every cold start (David 2026-06-17).
    // Checked before the localOnly / offline gates since it's local I/O,
    // not a network call. Fail-open: returns null on any error.
    const persisted = await readPersistedMasterPlay(key);
    if (persisted) {
      return persisted;
    }
    if (opts.localOnly || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      const none = emptyResult(key);
      unanswered.add(none);
      return none;
    }
    try {
      const payload = await fetchLichessExplorer(key, 'masters');
      const live = buildResultFromLichess(key, payload);
      if (live.source === 'none') confirmedEmpty.add(key);
      // Persist genuine live data so the next session skips the edge.
      // best-effort, fire-and-forget (only 'lichess-live' w/ games is
      // actually written — see masterPlayPersistence).
      void writePersistedMasterPlay(key, live);
      return live;
    } catch {
      // lichessExplorerService already emits its own `lichess-error`
      // audit — don't double-log. Just return empty.
      const none = emptyResult(key);
      unanswered.add(none);
      return none;
    }
  })();

  masterPlayCache.setInFlight(key, promise, (r) => !unanswered.has(r));
  const result = await promise;
  emitLookupAudit(key, result, Date.now() - started, opts);
  return result;
}

/** Test-only — clear everything (cache + lazy-loaded local DB).
 *  Production code never calls this. */
export function __resetMasterPlayLookupForTests(): void {
  __resetLocalDbForTests();
  masterPlayCache.clear();
  confirmedEmpty.clear();
}

interface TreePrefetchOptions {
  surface: string;
  /** Plies forward from the root to look up. */
  plies: number;
  /** A move below this share of its position's games is not followed. */
  branchShare: number;
  /** A position with fewer games than this is not expanded. */
  minNodeGames: number;
  /** A path whose product of shares falls below this is not followed — what
   *  it could add to any "usually" is too small to change it. */
  minWeight: number;
  /** Hard bound on lookups per call (the live explorer is rate-limited). */
  maxPositions: number;
  /** Test seam: the lookup to use. Production uses `lookupMasterPlay`.
   *  `localOnly`: memory and the device only, no network. */
  lookup?: (fen: string, localOnly: boolean) => Promise<MasterPlayResult>;
  /** A newer walk started: this one stops (one walk at a time). */
  superseded?: () => boolean;
  /** Test seam: is Lichess cooling down? Production uses `lichessCoolingDown`. */
  coolingDown?: () => boolean;
}

/**
 * LOOK THE MASTERS TREE UP AHEAD OF TIME (Learn, 2026-10-19): the readers on
 * the move path are synchronous (`masterMovesCachedSync`), so the first plies
 * of a game read "unknown" unless someone looked them up first. Walks the tree
 * level by level from `rootFen`, following the same branch rule its reader
 * uses, through memory → saved on the device → live — never the 37 MB local
 * file (`skipLocalDb`, the iOS memory rule). Returns the positions looked up.
 */
export async function prefetchMastersTree(rootFen: string, o: TreePrefetchOptions): Promise<number> {
  const lookup = o.lookup ?? ((f: string, localOnly: boolean) => lookupMasterPlay(f, { triggeredBy: 'opening-story', surface: o.surface, skipLocalDb: true, localOnly }));
  const coolingDown = o.coolingDown ?? lichessCoolingDown;
  const seen = new Set<string>();
  let level: Array<{ fen: string; weight: number }> = [{ fen: rootFen, weight: 1 }];
  let looked = 0;
  for (let d = 0; d <= o.plies && level.length > 0; d += 1) {
    const batch = level.filter((n) => { const k = positionFen(n.fen); if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => b.weight - a.weight)
      .slice(0, Math.max(0, o.maxPositions - looked));
    if (batch.length === 0) break;
    // ONE AT A TIME, the way Lichess asks to be called (Learn 2026-10-19: up to
    // 160 lookups at a game's start went out at once). A burst trips its rate
    // limit, and the cooldown shuts EVERY Lichess call off for half a minute or
    // more — the opponent's book move and the roads with it. While Lichess
    // cools down the walk reads memory and the device only, never the
    // network; a position nobody answered is not cached, so the next move's
    // walk asks for it again. A newer walk stops this one.
    const results: MasterPlayResult[] = [];
    for (const n of batch) {
      if (o.superseded?.()) return looked;
      looked += 1;
      results.push(await lookup(n.fen, coolingDown()).catch(() => emptyResult(n.fen)));
    }
    if (d === o.plies) break;
    const next: Array<{ fen: string; weight: number }> = [];
    batch.forEach((n, i) => {
      const r = results[i];
      if (r.totalGames < o.minNodeGames) return;
      for (const m of r.moves) {
        const w = n.weight * (m.games / r.totalGames);
        if (m.games / r.totalGames < o.branchShare || w < o.minWeight) continue;
        try {
          const c = new Chess(n.fen);
          c.move(m.san);
          next.push({ fen: c.fen(), weight: w });
        } catch { /* an illegal explorer move is skipped */ }
      }
    });
    level = next;
  }
  return looked;
}
