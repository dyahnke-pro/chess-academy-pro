// THE FACTS OUR COMPUTERS SAY ON ONE BOARD, from the bench's stored engine
// reads (data/danya-build-benchmark: reads.jsonl, try-reads.jsonl): the move
// `san` read on `fen` as the benchmark reads it — the board before and after,
// the pass board, the weighed candidates and the inner boards of the top
// tries — in both registers. Used by the gold-fires gate.
import { setMirrorKey, setMirrorBoard, type MirrorKeyEntry } from '../services/mirrorKey';
import { existsSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { linesOf, moverCost, evalOf, type EngineRead } from './replayGame';
import { classifyMove } from '../services/moveRating';
import { newLessonVoice, BRIEFING_LINE_PLIES } from '../services/reviewMoveBriefing';
import { type ThoughtFact, composeThought, NOT_LED } from '../services/thoughtComposer';
import { moveThoughtFacts, moveSquaresOf, purposeFact, studentMoveFacts, lessonBoardFacts } from '../services/moveThoughtFacts';
import { writerFor } from '../services/writerRegister';
import { NO_PREV_CAPTURE } from '../services/captureRun';
import { plyOfFen } from '../utils/plyOfFen';
import type { IntentReads } from '../services/moveIntent';
import { weighCandidateUcis, innerBoards } from '../services/weighedMoves';
import { foldScore } from '../services/humanReply';
import type { GameClock } from '../services/timeTroubleDetector';
import { gameArcs } from '../services/lookaheadPlan';
import { __setLocalDbForTests } from '../services/masterPlayLookup';
import { __setExplorerBookForTests } from '../services/mastersContinuation';
import { buildReviewSegmentsForTests, type ReviewMoveInput } from '../services/coachFeatureService';
import { isReviewUncapped } from '../services/reviewNarrationBuild';
import { onEverything } from '../services/everythingEvents';
import { DEFAULT_STUDENT_RATING } from '../services/ratingBands';
import { orderFollowUps, followFirstBoard } from '../services/swappedOrder';

const DIR = process.env.DANYA_FACTS_DIR ?? 'data/danya-build-benchmark';
const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const passKey = (fen: string): string => { const p = fen.split(' '); return [p[0], p[1] === 'w' ? 'b' : 'w', p[2], '-'].join(' '); };
type Raw = { uci: string[]; cp: number | null; mate: number | null };
const toRead = (x: Raw): EngineRead => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci });

type TryRead = { wide: EngineRead[]; fan: EngineRead[] };
// The reads the walk reads NOW (`pointAtSurface` points them at one surface's reads).
let READS: Map<string, EngineRead[]> | null = null;
let TRIES: Map<string, TryRead> | null = null;
// DANYA_SURFACE_READS=1: EACH SURFACE READS AT THE APP'S DEPTH (David 2026-12-16:
// the test walks read exactly what the app reads, per surface). Learn reads at
// COACH_TURN_DEPTH (14) on every move; Review at REVIEW_READ_DEPTH (16) on every
// position, plus the COST_REASON_DEPTH (20) read of the boards of a move that cost
// a pawn or more. Made by `scripts/danya-gold/surface-reads.py` into the bench dir:
// reads-learn.jsonl / try-reads-learn.jsonl (14), reads-review.jsonl /
// try-reads-review.jsonl (16), reads-cost.jsonl (20, Review only). Each surface's
// map is the bench's base reads overlaid with its own. Off by default, so old
// recordings still reproduce (both surfaces then read the base maps, as before).
const SURFACE_READS = !!process.env.DANYA_SURFACE_READS;
type Surface = 'learn' | 'review';
let BASE: { reads: Map<string, EngineRead[]>; tries: Map<string, TryRead> } | null = null;
let BY_SURFACE: Record<Surface, { reads: Map<string, EngineRead[]>; tries: Map<string, TryRead> }> | null = null;
/** The maps `load` filled; read before `load` ran is a broken walk, said by name. */
function loadedBase(): NonNullable<typeof BASE> { if (!BASE) throw new Error('danyaFactsOn: reads not loaded'); return BASE; }
function loadedReads(): Map<string, EngineRead[]> { if (!READS) throw new Error('danyaFactsOn: reads not loaded'); return READS; }
function loadedTries(): Map<string, TryRead> { if (!TRIES) throw new Error('danyaFactsOn: tries not loaded'); return TRIES; }
function readLines(name: string, into: Map<string, EngineRead[]>): void {
  if (!existsSync(`${DIR}/${name}`)) return;
  for (const l of readFileSync(`${DIR}/${name}`, 'utf8').split('\n')) {
    if (!l) continue;
    try { const r = JSON.parse(l) as { fen: string; lines: Raw[] }; into.set(key(r.fen), r.lines.filter((x) => x.uci.length).map(toRead)); } catch { /* */ }
  }
}
function readTries(name: string, into: Map<string, TryRead>): void {
  if (!existsSync(`${DIR}/${name}`)) return;
  for (const l of readFileSync(`${DIR}/${name}`, 'utf8').split('\n')) {
    if (!l) continue;
    try { const r = JSON.parse(l) as { fen: string; wide: Raw[]; fan: Raw[] }; into.set(key(r.fen), { wide: r.wide.filter((x) => x.uci.length).map(toRead), fan: r.fan.filter((x) => x.uci.length).map(toRead) }); } catch { /* */ }
  }
}
/** Point READS/TRIES at one surface's reads (no-op unless DANYA_SURFACE_READS). */
function pointAtSurface(s: Surface): void {
  load();
  const r = BY_SURFACE ? BY_SURFACE[s] : loadedBase();
  READS = r.reads; TRIES = r.tries;
}
function load(): void {
  if (BASE) return;
  READS = new Map();
  TRIES = new Map();
  // reads-extra.jsonl / try-reads-extra.jsonl (`scripts/danya-gold/extra-reads.py`):
  // the boards a computer needs that the round's first pass did not read — the
  // swapped order, the try boards. In the app each is an on-demand engine call.
  for (const name of ['reads.jsonl', 'reads-extra.jsonl']) {
    if (!existsSync(`${DIR}/${name}`)) continue;
    for (const l of readFileSync(`${DIR}/${name}`, 'utf8').split('\n')) {
      if (!l) continue;
      try { const r = JSON.parse(l) as { fen: string; lines: Raw[] }; READS.set(key(r.fen), r.lines.filter((x) => x.uci.length).map(toRead)); } catch { /* */ }
    }
  }
  for (const name of ['try-reads.jsonl', 'try-reads-extra.jsonl']) {
    if (!existsSync(`${DIR}/${name}`)) continue;
    for (const l of readFileSync(`${DIR}/${name}`, 'utf8').split('\n')) {
      if (!l) continue;
      try { const r = JSON.parse(l) as { fen: string; wide: Raw[]; fan: Raw[] }; TRIES.set(key(r.fen), { wide: r.wide.filter((x) => x.uci.length).map(toRead), fan: r.fan.filter((x) => x.uci.length).map(toRead) }); } catch { /* */ }
    }
  }
  BASE = { reads: READS, tries: TRIES };
  if (SURFACE_READS) {
    const surface = (reads: string[], tries: string): { reads: Map<string, EngineRead[]>; tries: Map<string, TryRead> } => {
      const m = new Map(loadedBase().reads); for (const n of reads) readLines(n, m);
      const t = new Map(loadedBase().tries); readTries(tries, t);
      return { reads: m, tries: t };
    };
    BY_SURFACE = { learn: surface(['reads-learn.jsonl'], 'try-reads-learn.jsonl'), review: surface(['reads-review.jsonl', 'reads-cost.jsonl'], 'try-reads-review.jsonl') };
  }
}

// THE GAME'S CLOCKS (`clocks.json` in the bench dir, per video: the game
// record's per-ply clocks): the board before a move, keyed, to its game and
// the move's ply index — so the clock reads (`timeTroubleDetector.clockReads`
// through `habitMoments`) fire on the bench as they do on a real game.
type ClockGame = { timeControl: string | null; whiteElo: number | null; blackElo: number | null; moves: Array<{ ply: number; fen: string; san: string | null; clock: number | null }> };
let CLOCKS: Map<string, GameClock> | null = null;
/** The game's moves up to the board, by the same keys as CLOCKS: the history a
 *  real game hands the reads (the opening the game is in, the story). */
const HISTORY = new Map<string, string[]>();
/** The mover's next move in the video's game after this one (the review holds the whole game). */
const NEXT_OWN = new Map<string, string>();
const CLOCK_VIDEOS = new Set<string>();
/** Each video's games as their moves, from the start (the Review walk's game). */
const GAME_PLIES = new Map<string, Array<Array<{ fen: string; san: string }>>>();
// Keyed by video too: the start position (and any shared opening board) is in
// every video's game, and a plain board key took the last video's clock and
// ratings for all of them (gaps-r5: Dj's first move read J4Wz's ratings).
function clockOf(fen: string, san: string, video?: string | null): GameClock | null {
  if (!CLOCKS) {
    CLOCKS = new Map();
    const f = `${DIR}/clocks.json`;
    if (existsSync(f)) {
      try {
        const byVideo = JSON.parse(readFileSync(f, 'utf8')) as Record<string, ClockGame[]>;
        for (const [vid, games] of Object.entries(byVideo)) {
          CLOCK_VIDEOS.add(vid);
          for (const g of games) {
            const plies = g.moves.slice(0, -1).map((m, k) => ({ fen: m.fen, san: g.moves[k + 1].san ?? '' }));
            if (plies.length && plies.every((p) => p.san)) GAME_PLIES.set(vid, [...(GAME_PLIES.get(vid) ?? []), plies]);
            const ms = g.moves.slice(1).map((m) => (m.clock == null ? null : Math.round(m.clock * 1000))) as unknown as number[];
            for (let k = 0; k + 1 < g.moves.length; k += 1) {
              const next = g.moves[k + 1];
              if (!next.san) continue;
              const gc = { clockRemainingMs: ms, timeControl: g.timeControl, whiteElo: g.whiteElo, blackElo: g.blackElo, ply: k };
              CLOCKS.set(`${key(g.moves[k].fen)}|${next.san}`, gc);
              CLOCKS.set(`${vid}|${key(g.moves[k].fen)}|${next.san}`, gc);
              const hist = g.moves.slice(1, k + 1).map((m) => m.san ?? '');
              if (hist.every(Boolean)) HISTORY.set(`${vid}|${key(g.moves[k].fen)}|${next.san}`, hist);
              const own = g.moves[k + 3]?.san;
              if (own) NEXT_OWN.set(`${vid}|${key(g.moves[k].fen)}|${next.san}`, own);
            }
          }
        }
      } catch { /* no clocks */ }
    }
  }
  // a video with its own clocks answers only from its own games
  if (video && CLOCK_VIDEOS.has(video)) return CLOCKS.get(`${video}|${key(fen)}|${san}`) ?? null;
  return CLOCKS.get(`${key(fen)}|${san}`) ?? null;
}

// DANYA_MIRROR_KEY=<json [{text, order}]>: THE MIRROR KEY decides what is said on a mirrored video
// (`mirrorKey.ts`): only the keyed sentences, in his order (scripts/danya-gold/mirror-key-entries.py).
if (process.env.DANYA_MIRROR_KEY && existsSync(process.env.DANYA_MIRROR_KEY)) setMirrorKey(JSON.parse(readFileSync(process.env.DANYA_MIRROR_KEY, 'utf8')) as MirrorKeyEntry[]);
const TRY_KEY: Record<string, string[]> | null = process.env.DANYA_TRY_KEY && existsSync(process.env.DANYA_TRY_KEY) ? JSON.parse(readFileSync(process.env.DANYA_TRY_KEY, 'utf8')) as Record<string, string[]> : null;
function candidates(fen: string, san: string | null): IntentReads['weigh'] {
  // DANYA_NO_TRIES=1: the walk without the all-move try reads (the cheap walk; a ply with them takes minutes).
  if (process.env.DANYA_NO_TRIES) return undefined;
  // DANYA_TRY_KEY=<json {boardKey: [uci, …]}>: THE KEY PICKS THE TRIES on a mirrored video — the
  // engine's top three plus the moves he looks at on that board, and nothing else (the full
  // all-move weighing takes minutes a ply; which lines to explore is fitted later from the keys).
  if (TRY_KEY) {
    const t0 = loadedTries().get(key(fen));
    if (!t0) return undefined;
    const white = fen.split(' ')[1] === 'w';
    const ranked = [...linesOf(t0.fan)].sort((a, b) => (white ? 1 : -1) * ((b.evaluation ?? 0) - (a.evaluation ?? 0)));
    const want = new Set(TRY_KEY[key(fen)] ?? []);
    const picked = [...ranked.slice(0, 3), ...ranked.slice(3).filter((l) => want.has(l.moves[0]))];
    return picked.length >= 2 ? picked.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null })) : undefined;
  }
  const t = loadedTries().get(key(fen));
  if (!t) return undefined;
  const wide = linesOf(t.wide).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate }));
  const picks = new Set(weighCandidateUcis(fen, san, wide, foldScore));
  const fan = linesOf(t.fan).filter((l) => picks.has(l.moves[0]));
  return fan.length >= 2 ? fan.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null })) : undefined;
}

// THE MASTERS' TABLES IN MEMORY, as the app holds them once loaded (the
// opening-theory reads — `offMainRoad`, the book roads — read them
// synchronously). Loaded once, when the files are there.
let BOOKS = false;
function loadBooks(): void {
  if (BOOKS) return;
  BOOKS = true;
  try {
    if (existsSync('public/data/openings-masters-db.json')) __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')) as never);
    if (existsSync('public/data/masters-explorer-book.json')) __setExplorerBookForTests(JSON.parse(readFileSync('public/data/masters-explorer-book.json', 'utf8')) as never);
  } catch { /* no books */ }
}

// THE WHOLE GAME (`games.json` in the bench dir, per video): the review reads
// the game across its moves (`gameArcSteps` — the plan arc and the move the
// game turned on). The move read on `fen` is found in the video's game by its
// board, and the arc's events at that move are its facts.
let GAMES: Record<string, string[][]> | null = null;
const ARCS = new Map<string, ReturnType<typeof gameArcs>>();
function arcFacts(video: string, fen: string, san: string, student: 'w' | 'b'): ThoughtFact[] {
  if (!GAMES) { const f = `${DIR}/games.json`; GAMES = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) as Record<string, string[][]> : {}; }
  const out: ThoughtFact[] = [];
  (GAMES[video] ?? []).forEach((sans, gi) => {
    const c = new Chess();
    for (let i = 0; i < sans.length; i += 1) {
      const here = key(c.fen());
      try { c.move(sans[i]); } catch { return; }
      if (here !== key(fen) || sans[i] !== san) continue;
      const k = `${video}#${gi}#${student}`;
      const arcs = ARCS.get(k) ?? gameArcs(sans, student === 'w' ? 'white' : 'black');
      ARCS.set(k, arcs);
      for (const e of arcs.get(i) ?? []) out.push({ computer: 'gameArcSteps', text: e.text, squares: e.squares } as unknown as ThoughtFact);
      return;
    }
  });
  return out;
}

/** `opts.history`: the game's moves to `fen` (the reads that need the game so
 *  far). `opts.video`: the video whose game holds this move (the review's
 *  whole-game reads). */
export function factsOn(fen: string, san: string, student: 'w' | 'b', opts: { history?: readonly string[] | null; video?: string | null; spoken?: { live: ThoughtFact[]; review: ThoughtFact[] }; held?: { live: Array<{ fact: ThoughtFact; why: string }>; review: Array<{ fact: ThoughtFact; why: string }> } } = {}): ThoughtFact[] {
  load();
  loadBooks();
  let fenAfter: string;
  try { const c = new Chess(fen); c.move(san); fenAfter = c.fen(); } catch { return []; }
  const mover = fen.split(' ')[1] as 'w' | 'b';
  // One surface's reads of the move (Learn's for the live register, Review's for
  // the review register; the same base reads for both when surface reads are off).
  const readsOn = (surface: Surface): { reads: IntentReads | null; costCp: number | null; line: string[] | null } => {
  pointAtSurface(surface);
  const before = loadedReads().get(key(fen)) ?? [];
  const after = loadedReads().get(key(fenAfter)) ?? [];
  const weigh = candidates(fen, san);
  const inner = weigh ? innerBoards(fen, san, weigh).flatMap((b) => { const w = candidates(b.fen, null); return w ? [{ path: b.path, reads: w }] : []; }) : [];
  // THE SWAPPED ORDER (`moveOrder`): the mover's follow-up played first — the
  // engine's follow-up (its line's second move) and, in a game, the mover's next
  // move in that game — each read where it is legal before the move. In the app:
  // `engineComputers.readEngineComputers` / the lesson generator make the read.
  clockOf(fen, san, opts.video);
  const follows: string[] = [];
  const engineFollow = after[0]?.pv?.[1];
  if (engineFollow) follows.push(engineFollow);
  const gameNext = opts.video ? NEXT_OWN.get(`${opts.video}|${key(fen)}|${san}`) : undefined;
  if (gameNext) { try { const m = new Chess(fen).move(gameNext); if (m) follows.push(`${m.from}${m.to}${m.promotion ?? ''}`); } catch { /* not legal before the move */ } }
  const firsts = follows.filter((u, k, a) => a.indexOf(u) === k).flatMap((u) => {
    try {
      const c = new Chess(fen);
      c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      const r = loadedReads().get(key(c.fen()));
      const l = r && r.length ? linesOf(r)[0] : undefined;
      return l ? [{ uci: u, line: l }] : [];
    } catch { return []; }
  });
  // The same read on the board ahead (`nextFollowFirst`): best move X, then
  // the mover's follow-up Y (after[0].pv[2]) played first on fenAfter.
  const nextFollowFirst = ((): { uci: string; line: ReturnType<typeof linesOf>[number] } | null => {
    const pv = after[0]?.pv ?? []; const y = pv[2];
    if (!y) return null;
    try {
      const c = new Chess(fenAfter);
      if (!c.move({ from: y.slice(0, 2), to: y.slice(2, 4), promotion: y[4] })) return null;
      const r = loadedReads().get(key(c.fen()));
      return r && r.length ? { uci: y, line: linesOf(r)[0] } : null;
    } catch { return null; }
  })();
  // (a follow-up not legal before the move goes with no read of its own: the
  // move is what makes it possible — `moveOrder` says so)
  // (the mover's next two own moves in each line: pv[1] and pv[3])
  const followFirstMore = after.slice(0, 4).flatMap((a) => [a.pv?.[1], a.pv?.[3]].filter((y): y is string => !!y).flatMap((y) => {
    const xl = linesOf([a])[0];
    let legal = false; let sw = '';
    try { const c = new Chess(fen); legal = !!c.move({ from: y.slice(0, 2), to: y.slice(2, 4), promotion: y[4] }); sw = c.fen(); } catch { legal = false; }
    if (!legal) return [{ uci: y, line: xl, xLine: xl }];
    const r = loadedReads().get(key(sw)); return r && r.length ? [{ uci: y, line: linesOf(r)[0], xLine: xl }] : [];
  }));
  const reads: IntentReads | null = before.length || after.length ? {
    before: linesOf(before), after: linesOf(after),
    passBefore: linesOf(loadedReads().get(passKey(fen)) ?? []), passAfter: linesOf(loadedReads().get(passKey(fenAfter)) ?? []),
    ...(weigh ? { weigh } : {}), ...(inner.length ? { inner } : {}),
    ...(firsts.length ? { followFirst: firsts[0], followFirstAlts: firsts.slice(1) } : {}), ...(nextFollowFirst ? { nextFollowFirst } : {}), ...(followFirstMore.length ? { followFirstMore } : {}),
  } : null;
  const costCp = before.length && after.length ? moverCost(mover, before[0], after[0]) : null;
  const line = (after[0]?.pv ?? []).length ? ((): string[] => { const c = new Chess(fenAfter); const o: string[] = []; for (const u of after[0].pv) { try { o.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } } return o; })().slice(0, BRIEFING_LINE_PLIES) : null;
  return { reads, costCp, line };
  };
  const learnReads = readsOn('learn');
  const bySurface = { live: learnReads, review: SURFACE_READS ? readsOn('review') : learnReads };
  // No history given: the video's own game supplies it, when the move is one
  // of its moves (an analysis board has none — read from the board alone).
  clockOf(fen, san, opts.video);
  const history = opts.history ?? (opts.video ? HISTORY.get(`${opts.video}|${key(fen)}|${san}`) ?? [] : []);
  const out: ThoughtFact[] = [];
  // The key's board (`setMirrorBoard`): the lesson composes this move on its own boards.
  setMirrorBoard({ fenBefore: fen, fenAfter });
  for (const reg of ['live', 'review'] as const) {
    const { reads, costCp, line } = bySurface[reg];
    const w = writerFor(reg === 'live' ? 'lesson' : 'review');
    const shown = { register: reg, namesPlayedMove: true, poolDepth: true, theory: true, story: true, namesOpening: true,
      fenBefore: fen, san, clock: clockOf(fen, san, opts.video), prev: NO_PREV_CAPTURE, moverIsStudent: mover === student, line, history: [...history], theirLast: null, reads, costCp } as const;
    const input = { ...shown, tense: (reg === 'live' ? 'now' : w.tense), plainThreatsSeen: false, moveReads: w.moveReads, soundPlies: null, unpricedCredit: w.unpricedCredit } as const;
    const voice = newLessonVoice();
    voice.story.reach(plyOfFen(fen));
    const reg_: ThoughtFact[] = [];
    try {
      reg_.push(...moveThoughtFacts({ ...input, phrases: voice.phrases } as Parameters<typeof moveThoughtFacts>[0]));
      const p = purposeFact(input as Parameters<typeof purposeFact>[0], voice);
      if (p) reg_.push(p);
      reg_.push(...studentMoveFacts(input as Parameters<typeof studentMoveFacts>[0]), ...lessonBoardFacts(input as Parameters<typeof lessonBoardFacts>[0]));
    } catch { /* a computer that throws fires nothing */ }
    out.push(...reg_);
    // SAID ON ITS OWN BOARD (David 2026-12-09: "In the position the computer was
    // made from, it needs to be 100% said"): what the surface's composer keeps.
    if (opts.spoken) {
      try { const t = composeThought(reg_, reg === 'live' ? 'lesson' : 'review', voice, NOT_LED, null, moveSquaresOf(fen, san)); opts.spoken[reg].push(...t.kept); opts.held?.[reg].push(...t.held); if (process.env.DANYA_HELD) for (const h of t.held) console.log('HELD', reg, h.why, h.fact.computer, '|', h.fact.text.slice(0, 90)); } catch { /* nothing kept */ }
    }
  }
  setMirrorBoard(null);
  if (opts.video) out.push(...arcFacts(opts.video, fen, san, student));
  // WHAT REVIEW SAYS IS WHAT THE REVIEW WALK SAYS (coordinator 2026-12-10:
  // the check measures what Review actually speaks): the move run through the
  // app's own walk (`buildReviewSegmentsForTests` → `reviewSegmentSteps`), its
  // facets and its thought, read off the doors that decide them (the review
  // composer and the moment door) — never a second copy of Review's list here.
  if (opts.spoken) {
    const w = reviewWalkOn(fen, san, student, fenAfter, opts.video ?? null);
    opts.spoken.review = w.said;
    if (opts.held) opts.held.review = w.held;
  }
  return out;
}

/** One ply of the Review walk as the walk's doors decided it. */
type WalkPly = { said: ThoughtFact[]; held: Array<{ fact: ThoughtFact; why: string }> };
/** A board's record reads as the stored annotation carries them. */
// THE RECORD WEIGHS EVERY MOVE PAST THE BOOK (`gameAnalysisService` →
// `weighedReads`, skipped only while `leadingBookPlies` says the game is in
// book). The bench read the candidates (try-reads) on some boards only; on a
// board without them the walk had no fan and no try could run, though the
// app's record has one there. The bench's own MultiPV read of the board is
// that fan (danya unfired fixer, 2026-12-10: 33 of 39 rows computed and
// absent from the walk sat on boards without try-reads).
function plyInput(ply: number, fen: string, san: string, first: boolean, video: string | null = null, gameNextOwn: string | null = null): ReviewMoveInput | null {
  let fenAfter: string; let mover: 'w' | 'b'; let uci: string;
  try { const c = new Chess(fen); const m = c.move(san); fenAfter = c.fen(); mover = m.color; uci = `${m.from}${m.to}${m.promotion ?? ''}`; } catch { return null; }
  const before = loadedReads().get(key(fen)) ?? [];
  const after = loadedReads().get(key(fenAfter)) ?? [];
  const top = before[0];
  const evalBefore = top ? evalOf(top) : null;
  const evalAfter = after[0] ? evalOf(after[0]) : null;
  const weigh = candidates(fen, san) ?? (before.length >= 2 ? linesOf(before).map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null })) : undefined);
  // The grade the record carries (`gameAnalysisService` through the one classifier).
  const q = evalBefore !== null && evalAfter !== null
    ? classifyMove({ wasBest: top?.pv?.[0] === uci, cpLoss: Math.max(0, mover === 'w' ? evalBefore - evalAfter : evalAfter - evalBefore), missedMate: null, allowedMate: null, evalBefore, evalAfter, isWhiteMove: mover === 'w' })
    : null;
  const classification: ReviewMoveInput['classification'] = q === 'inaccuracy' || q === 'mistake' || q === 'blunder' ? q : q ? 'good' : null;
  return {
    ply, san, isCoachMove: false, classification, fenAfter, ...(first ? { fenBefore: fen } : {}),
    // The game record's clocks, as the app's Review has them (the clock habits).
    ...((): { clock?: GameClock } => { const clk = clockOf(fen, san, video); return clk ? { clock: clk } : {}; })(),
    evaluation: evalAfter ?? evalBefore, preMoveEval: evalBefore,
    bestMove: top?.pv?.[0] ?? null, ...(evalBefore !== null ? { bestMoveEval: evalBefore } : {}),
    pv: {
      afterBest: (top?.pv ?? []).slice(1), afterPlayed: after[0]?.pv ?? [], depth: SURFACE_READS ? 16 : 14,
      ...(top?.earlier?.length ? { earlierBest: [...top.earlier] } : {}),
      ...(after[0]?.earlier?.length ? { earlierPlayed: [...after[0].earlier] } : {}),
    },
    ...(weigh ? { weighed: { depth: SURFACE_READS ? 16 : 14, reads: weigh.map((r) => ({ moves: [...r.moves], evaluation: r.evaluation, mate: r.mate })) } } : {}),
    // THE SWAPPED ORDERS, as the record reads them (`gameAnalysisService.orderReadsFor`): each
    // follow-up played first on this board, its read the bench's read of that board.
    ...((): { orderReads?: ReviewMoveInput['orderReads'] } => {
      const lineAfter = (after[0]?.pv ?? []).length ? (() => { const cc = new Chess(fenAfter); const o: string[] = []; for (const u of after[0].pv) { try { o.push(cc.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } } return o; })() : null;
      const bestLine = (top?.pv ?? []).length ? (() => { const cc = new Chess(fen); const o: string[] = []; for (const u of top.pv) { try { o.push(cc.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } } return o; })() : null;
      const follows = orderFollowUps(fen, san, lineAfter, gameNextOwn, bestLine, new Set((weigh ?? []).map((r) => r.moves[0]).filter((u): u is string => !!u)));
      const reads = follows.filter((f) => f.read).flatMap((f) => {
        const b = followFirstBoard(fen, f.uci);
        const r = b ? loadedReads().get(key(b.fen))?.[0] : undefined;
        return r && r.pv.length ? [{ moves: [f.uci, ...r.pv], evaluation: evalOf(r), mate: r.mate }] : [];
      });
      const gameNext = follows.find((f) => f.role === 'game')?.uci ?? null;
      return reads.length || gameNext ? { orderReads: { depth: SURFACE_READS ? 16 : 14, reads, gameNext } } : {};
    })(),
  };
}
/** The walk over a run of moves: each ply's said and held, by the board after it. */
function walk(start: string, sans: readonly string[], student: 'w' | 'b', video: string | null = null): Map<string, WalkPly> {
  pointAtSurface('review');
  const inputs: ReviewMoveInput[] = [];
  const c = new Chess(start);
  const ply0 = plyOfFen(start);
  for (let k = 0; k < sans.length; k += 1) {
    const inp = plyInput(ply0 + k + 1, c.fen(), sans[k], k === 0, video, sans[k + 2] ?? null);
    if (!inp) break;
    inputs.push(inp);
    c.move(sans[k]);
  }
  const byBoard = new Map<string, WalkPly>();
  const afters = new Set(inputs.map((x) => key(x.fenAfter)));
  // The walk builds each move's facets, then its thought (the review
  // composer), then decides the moment: a thought's lines belong to the move
  // whose moment row comes next.
  let pending: WalkPly = { said: [], held: [] };
  const take = (into: WalkPly, lines: ReadonlyArray<{ computer: string; text: string; kind: string | null; said: boolean; why: string | null }>): void => {
    for (const l of lines) {
      const f = { computer: l.computer.replace(/ \(.*\)$/, ''), text: l.text, kind: l.kind } as unknown as ThoughtFact;
      if (l.said) into.said.push(f); else into.held.push({ fact: f, why: l.why ?? 'quiet' });
    }
  };
  const off = onEverything((row) => {
    if (row.door === 'composer' && row.surface === 'review') { take(pending, row.lines); return; }
    if (row.door === 'facet') {
      // A facet the facet layer held (a say-once memory, a plan rule): held
      // on its own move with the layer's reason.
      const k = row.at ? key(row.at.fen) : null;
      if (k && afters.has(k)) { const here = byBoard.get(k) ?? { said: [], held: [] }; take(here, row.lines); byBoard.set(k, here); }
      return;
    }
    if (row.door !== 'moment') return;
    const at = row.lines.map((l) => (l.fen ? key(l.fen) : null)).find((k) => k !== null && afters.has(k));
    if (!at) return;
    const here = byBoard.get(at) ?? { said: [], held: [] };
    // The thought reaches the walk as one facet (`moveThoughtFacts`): its
    // kept lines are said only when the moment door says that facet.
    const thought = row.lines.find((l) => l.computer === 'moveThoughtFacts');
    if (!thought || thought.said) here.said.push(...pending.said);
    else here.held.push(...pending.said.map((fact) => ({ fact, why: `thought held at the moment door: ${thought.why ?? 'quiet'}` })));
    here.held.push(...pending.held);
    pending = { said: [], held: [] };
    take(here, row.lines);
    byBoard.set(at, here);
  });
  try { buildReviewSegmentsForTests(inputs, student === 'w' ? 'white' : 'black', null, isReviewUncapped(), DEFAULT_STUDENT_RATING); } catch (e) { /* a walk that throws says nothing */ if (process.env.DANYA_WALK_DEBUG) console.error('walk threw', e); } finally { off(); }
  return byBoard;
}
const WALKS = new Map<string, Map<string, WalkPly>>();
/** The move as Review says it: the game's own walk when the move is one of
 *  the video's game moves (its story, its need, the moves before it), else the
 *  move walked from its own board. */
function reviewWalkOn(fen: string, san: string, student: 'w' | 'b', fenAfter: string, video: string | null): WalkPly {
  const games = video ? GAME_PLIES.get(video) : undefined;
  const game = games?.find((g) => g.some((p) => key(p.fen) === key(fen) && p.san === san));
  if (games && game) {
    const id = `${video ?? ''}|${student}|${games.indexOf(game)}`;
    const walked = WALKS.get(id) ?? walk(game[0].fen, game.map((p) => p.san), student, video);
    WALKS.set(id, walked);
    return walked.get(key(fenAfter)) ?? { said: [], held: [] };
  }
  // A board off the game (a board inside his line): the record's next move is the engine's reply, so
  // the move's record reads the other side's choices on the board after it (`storedIntentReads`'s
  // next fan), as a game move's does — with one move walked, the tries there were never read.
  const reply = ((): string | null => { const u = loadedReads().get(key(fenAfter))?.[0]?.pv?.[0]; if (!u) return null; try { return new Chess(fenAfter).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san; } catch { return null; } })();
  return walk(fen, reply ? [san, reply] : [san], student, video).get(key(fenAfter)) ?? { said: [], held: [] };
}

/** What the composers actually SAY on this board: the facts the lesson (live)
 *  and the Review composer keep. A computer counts as built only when its idea
 *  is in one of these on the board it was built from (README: what built means). */
/** The game moves of `video` played FROM `fen` and played ONTO it — the move a
 *  fire row's read board belongs to (`readFen`). */
export function gameMovesAround(video: string, fen: string): Array<{ fen: string; san: string }> {
  const out: Array<{ fen: string; san: string }> = [];
  for (const g of GAME_PLIES.get(video) ?? []) g.forEach((p, i) => {
    if (key(p.fen) === key(fen)) out.push(p);
    if (g[i + 1] && key(g[i + 1].fen) === key(fen)) out.push(p);
  });
  return out;
}

export function spokenOn(fen: string, san: string, student: 'w' | 'b', opts: { history?: readonly string[] | null; video?: string | null } = {}): { live: ThoughtFact[]; review: ThoughtFact[] } {
  const spoken = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] };
  factsOn(fen, san, student, { ...opts, spoken });
  return spoken;
}
