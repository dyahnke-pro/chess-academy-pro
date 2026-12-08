// THE DANYA BENCHMARK, step 2 (WO-DANYA-COMPUTERS, 2026-12-07): run our
// computers on the board of every transcript-gold idea and record what they
// CALCULATE (every fact the lesson pool computed) and what they SAY (the facts
// the composer kept), in both registers.
//
// Inputs (`scripts/danya-gold/bench-prep.py`): data/danya-build-benchmark/
// items.json (each idea, its board, its route, the moves read there: `into` —
// the move that made the board, `next` — his named move or the game's next,
// `best` — the engine's best) and reads.jsonl (Stockfish fixtures, fen-keyed).
// Output: audit-reports/danya-benchmark-facts.jsonl, one row per idea; graded by
// `scripts/danya-gold/bench-judge.py`.
//
// Each board is read with a fresh lesson memory (no say-once from earlier
// moves of the game), so "said" here is what the composer keeps on that board
// alone; a game walk can only say less.
//
//   DANYA_BENCHMARK=1 [DANYA_BENCHMARK_IDS=<video>#<k>,…] npx vitest run src/services/danyaBenchmark.measure.test.ts
import { it } from 'vitest';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { linesOf, moverCost, type EngineRead } from '../test/replayGame';
import { newLessonVoice, BRIEFING_LINE_PLIES } from './reviewMoveBriefing';
import { composeThought, NOT_LED, type ThoughtFact } from './thoughtComposer';
import { moveThoughtFacts, moveSquaresOf, purposeFact, studentMoveFacts, lessonBoardFacts } from './moveThoughtFacts';
import { writerFor } from './writerRegister';
import { afterCapture, NO_PREV_CAPTURE, type PrevCaptureContext } from './captureRun';
import { __setLocalDbForTests } from './masterPlayLookup';
import { __setContinuationsForTests, __setExplorerBookForTests } from './mastersContinuation';
import { setOpeningIdentity } from './openingIdentity';
import { setOpeningPositions } from './openingPositions';
import { setKnownSlipIndexForTests } from './knownSlips';
import { plyOfFen } from '../utils/plyOfFen';
import type { IntentReads } from './moveIntent';
import { weighCandidateUcis, innerBoards } from './weighedMoves';
import { foldScore } from './humanReply';
import type { GameClock } from './timeTroubleDetector';

const DIR = process.env.DANYA_BENCHMARK_DIR ?? 'data/danya-build-benchmark';
const RUN = process.env.DANYA_BENCHMARK === '1' && existsSync(`${DIR}/items.json`);

interface BenchMove { role: 'into' | 'next' | 'best' | 'past' | 'named' | 'recall' | 'alt' | 'ahead'; history: string[] | null; fenBefore: string; san: string; fenAfter: string }
interface Item { id: string; video: string; board: string | null; student: 'w' | 'b'; history: string[] | null; moves: BenchMove[]; register: string }

const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
/** The null-move board's key (the side to move passes; python-chess clears e.p.). */
const passKey = (fen: string): string => { const p = fen.split(' '); return [p[0], p[1] === 'w' ? 'b' : 'w', p[2], '-'].join(' '); };

function loadReads(): Map<string, EngineRead[]> {
  const out = new Map<string, EngineRead[]>();
  for (const l of readFileSync(`${DIR}/reads.jsonl`, 'utf8').split('\n')) {
    if (!l) continue;
    try {
      const r = JSON.parse(l) as { fen: string; lines: Array<{ uci: string[]; cp: number | null; mate: number | null }> };
      out.set(key(r.fen), r.lines.filter((x) => x.uci.length > 0).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci })));
    } catch { /* a line mid-write */ }
  }
  return out;
}

type Fact = Pick<ThoughtFact, 'id' | 'computer' | 'idea' | 'step' | 'source' | 'group' | 'text' | 'kind' | 'seat'>;

it.runIf(RUN)('his ideas on their boards: what our computers calculate and say', { timeout: 6 * 3600_000 }, () => {
  __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')));
  __setContinuationsForTests(JSON.parse(readFileSync('public/data/masters-continuations.json', 'utf8')).positions);
  if (existsSync('public/data/masters-explorer-book.json')) __setExplorerBookForTests(JSON.parse(readFileSync('public/data/masters-explorer-book.json', 'utf8')));
  setOpeningIdentity(JSON.parse(readFileSync('public/data/opening-identity.json', 'utf8')));
  setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')) as Record<string, [string, number]>);
  setKnownSlipIndexForTests((JSON.parse(readFileSync('public/data/club-gems.json', 'utf8')) as { boards: Record<string, never[]> }).boards);

  const reads = loadReads();
  const only = new Set((process.env.DANYA_BENCHMARK_IDS ?? '').split(',').filter(Boolean));
  const studentOf = new Map((JSON.parse(readFileSync(`${DIR}/items.json`, 'utf8')) as Item[]).map((i) => [i.id, i.student]));
  const [si, sn] = (process.env.DANYA_BENCHMARK_SHARD ?? '0/1').split('/').map(Number);
  const items = (JSON.parse(readFileSync(`${DIR}/items.json`, 'utf8')) as Item[])
    .filter((i) => only.size === 0 || only.has(i.id))
    .filter((_, k) => k % sn === si);
  // A MOVE READ ONCE IS READ ONCE (DANYA_BENCHMARK_REUSE=1): a move cache keyed
  // by board, move, seat and route, seeded from earlier runs' rows. Only for a
  // run on UNCHANGED computers — after a build, run without it.
  const cache = new Map<string, unknown>();
  const cacheKey = (fenBefore: string, san: string, student: string, routed: boolean): string => `${key(fenBefore)}|${san}|${student}|${routed ? 1 : 0}`;
  if (process.env.DANYA_BENCHMARK_REUSE === '1') {
    for (const f of (process.env.DANYA_BENCHMARK_REUSE_FROM ?? 'audit-reports/danya-benchmark-facts.jsonl').split(',')) {
      if (!existsSync(f)) continue;
      for (const l of readFileSync(f, 'utf8').split('\n')) {
        if (!l) continue;
        try {
          const r = JSON.parse(l) as { id: string; moves: Array<{ san: string; fenBefore: string; routed: boolean; live: unknown; review: unknown; own: boolean }> };
          const stu = (JSON.parse(JSON.stringify(studentOf.get(r.id) ?? 'w')) as string);
          for (const m of r.moves) cache.set(cacheKey(m.fenBefore, m.san, stu, m.routed), { routed: m.routed, own: m.own, live: m.live, review: m.review });
        } catch { /* skip */ }
      }
    }
  }
  const rows: string[] = [];
  const started = Date.now();
  mkdirSync('audit-reports', { recursive: true });
  let n = 0;
  for (const it2 of items) {
    n++;
    const row: Record<string, unknown> = { id: it2.id, moves: [] as unknown[] };
    for (const m of it2.moves) {
      const ck = cacheKey(m.fenBefore, m.san, it2.student, m.history !== null);
      let out = cache.get(ck);
      if (!out) {
        out = readMove(m, it2.student, reads);
        cache.set(ck, out);
      }
      (row.moves as unknown[]).push({ role: m.role, san: m.san, fenBefore: m.fenBefore, ...(out as object) });
    }
    rows.push(JSON.stringify(row));
    if (n % 50 === 0) writeFileSync(`audit-reports/danya-benchmark-facts.${si}.partial.jsonl`, rows.join('\n') + '\n');
    if (n % 50 === 0) writeFileSync(`audit-reports/danya-benchmark.progress-${si}.log`, `${n}/${items.length} ${Math.round((Date.now() - started) / 1000)}s\n`);
  }
  const outFile = process.env.DANYA_BENCHMARK_OUT ?? (sn > 1 ? `audit-reports/danya-benchmark-facts.${si}.jsonl` : 'audit-reports/danya-benchmark-facts.jsonl');
  writeFileSync(outFile, rows.join('\n') + '\n');
});

// THE WEIGHING READ (lead ruling 2026-12-08): where try-reads.jsonl holds a
// board's wide read and fan, the moves the app's own weighing read picks
// (`weighCandidateUcis`, the same function `weighedReads` calls) are fed as
// `reads.weigh` — the fan lines of those moves only, never one the app skips.
type TryRead = { wide: EngineRead[]; fan: EngineRead[] };
const toRead = (x: { uci: string[]; cp: number | null; mate: number | null }): EngineRead => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci });
const tryReads: Map<string, TryRead> = ((): Map<string, TryRead> => {
  const out = new Map<string, TryRead>();
  const f = `${DIR}/try-reads.jsonl`;
  if (!existsSync(f)) return out;
  for (const l of readFileSync(f, 'utf8').split('\n')) {
    if (!l) continue;
    try {
      const r = JSON.parse(l) as { fen: string; wide: Array<{ uci: string[]; cp: number | null; mate: number | null }>; fan: Array<{ uci: string[]; cp: number | null; mate: number | null }> };
      out.set(key(r.fen), { wide: r.wide.filter((x) => x.uci.length > 0).map(toRead), fan: r.fan.filter((x) => x.uci.length > 0).map(toRead) });
    } catch { /* a line mid-write */ }
  }
  return out;
})();
/** The inner boards of the top tries (`innerBoards`, what Review's weighing
 *  read searches): each board's candidates, picked by the same model, from
 *  try-reads.jsonl. */
function innerOf(fenBefore: string, san: string, weigh: IntentReads['weigh']): IntentReads['inner'] {
  if (!weigh?.length) return undefined;
  const out: NonNullable<IntentReads['inner']>[number][] = [];
  for (const b of innerBoards(fenBefore, san, weigh)) {
    const t = tryReads.get(key(b.fen));
    if (!t) continue;
    const wide = linesOf(t.wide).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate }));
    const picks = new Set(weighCandidateUcis(b.fen, null, wide, foldScore));
    const fan = linesOf(t.fan).filter((l) => picks.has(l.moves[0]));
    if (fan.length >= 2) out.push({ path: b.path, reads: fan.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null })) });
  }
  return out.length ? out : undefined;
}
// THE GAME'S CLOCKS AND RATINGS (row 15): clocks.json holds each benchmark
// game's per-move clock and ratings; a board found in a game is read with the
// game's fields exactly as the app's GameRecord carries them (`GameClock`).
type ClockGame = { whiteElo: number | null; blackElo: number | null; timeControl: string | null; moves: Array<{ ply: number; fen: string; clock: number | null }> };
const clockGames: ClockGame[] = ((): ClockGame[] => {
  const f = `${DIR}/clocks.json`;
  if (!existsSync(f)) return [];
  const d = JSON.parse(readFileSync(f, 'utf8')) as Record<string, ClockGame[]>;
  return Object.values(d).flat();
})();
function clockOf(fenBefore: string): GameClock | null {
  for (const g of clockGames) {
    const at = g.moves.find((m) => key(m.fen) === key(fenBefore));
    if (!at) continue;
    const ms = g.moves.filter((m) => m.ply >= 1).sort((a, b) => a.ply - b.ply).map((m) => (m.clock == null ? NaN : Math.round(m.clock * 1000)));
    if (ms.some((x) => Number.isNaN(x))) return { clockRemainingMs: [], timeControl: g.timeControl, whiteElo: g.whiteElo, blackElo: g.blackElo, ply: at.ply };
    return { clockRemainingMs: ms, timeControl: g.timeControl, whiteElo: g.whiteElo, blackElo: g.blackElo, ply: at.ply };
  }
  return null;
}

function weighOf(fenBefore: string, san: string): IntentReads['weigh'] {
  const t = tryReads.get(key(fenBefore));
  if (!t) return undefined;
  const wide = linesOf(t.wide).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate }));
  const picks = new Set(weighCandidateUcis(fenBefore, san, wide, foldScore));
  const fan = linesOf(t.fan).filter((l) => picks.has(l.moves[0]));
  return fan.length >= 2 ? fan.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null })) : undefined;
}

function readMove(m: BenchMove, student: 'w' | 'b', reads: Map<string, EngineRead[]>): Record<string, unknown> {
  // the game behind the move (a route from the start, or none)
  const history = m.history ?? [];
  const c = new Chess();
  let prev: PrevCaptureContext = NO_PREV_CAPTURE;
  let theirLast: { fenBefore: string; san: string } | null = null;
  let routed = m.history !== null;
  if (routed) {
    try {
      for (let k = 0; k < history.length; k++) {
        const fb = c.fen();
        const mv = c.move(history[k]);
        prev = afterCapture(prev, mv);
        if (k === history.length - 1) theirLast = { fenBefore: fb, san: mv.san };
      }
      if (key(c.fen()) !== key(m.fenBefore)) routed = false;
    } catch { routed = false; }
  }
  const fenBefore = m.fenBefore;
  const mover = fenBefore.split(' ')[1] as 'w' | 'b';
  const own = mover === student;
  const before = reads.get(key(fenBefore)) ?? [];
  const after = reads.get(key(m.fenAfter)) ?? [];
  const passBefore = reads.get(passKey(fenBefore)) ?? [];
  const passAfter = reads.get(passKey(m.fenAfter)) ?? [];
  const weigh = weighOf(fenBefore, m.san);
  const inner = innerOf(fenBefore, m.san, weigh);
  const ir: IntentReads | null = before.length || after.length ? { before: linesOf(before), after: linesOf(after), passBefore: linesOf(passBefore), passAfter: linesOf(passAfter), ...(weigh ? { weigh } : {}), ...(inner ? { inner } : {}) } : null;
  const costCp = before.length && after.length ? moverCost(mover, before[0], after[0]) : null;
  // the line after the move: the engine's line from the board after it
  const line = (after[0]?.pv ?? []).length ? uciLineToSan(m.fenAfter, after[0].pv).slice(0, BRIEFING_LINE_PLIES) : null;
  const res: Record<string, unknown> = { routed, own };
  for (const reg of ['live', 'review'] as const) {
    const w = writerFor(reg === 'live' ? 'lesson' : 'review');
    const shown = { register: reg, namesPlayedMove: true, poolDepth: true, theory: true, story: true, namesOpening: true,
      fenBefore, san: m.san, clock: clockOf(fenBefore), prev: routed ? prev : NO_PREV_CAPTURE, moverIsStudent: own, line,
      history: routed ? history : [], theirLast: routed ? theirLast : null, reads: ir, costCp } as const;
    const input = { ...shown, tense: (reg === 'live' ? 'now' : w.tense), plainThreatsSeen: false, moveReads: w.moveReads, soundPlies: null, unpricedCredit: w.unpricedCredit } as const;
    const voice = newLessonVoice();
    voice.story.reach(plyOfFen(fenBefore));
    let facts: ThoughtFact[] = [];
    let err: string | null = null;
    try {
      const fs = moveThoughtFacts({ ...input, phrases: voice.phrases } as Parameters<typeof moveThoughtFacts>[0]);
      const purpose = purposeFact(input as Parameters<typeof purposeFact>[0], voice);
      facts = [...fs, ...(purpose ? [purpose] : []), ...studentMoveFacts(input as Parameters<typeof studentMoveFacts>[0]), ...lessonBoardFacts(input as Parameters<typeof lessonBoardFacts>[0])];
    } catch (e) { err = String(e).slice(0, 200); }
    const surface = reg === 'live' ? 'lesson' : 'review';
    let keptIds = new Set<string>();
    let held = new Map<string, string>();
    try {
      const composed = composeThought(facts, surface, voice, NOT_LED, null, moveSquaresOf(fenBefore, m.san));
      keptIds = new Set(composed.kept.map((f) => f.id));
      held = new Map(composed.held.map((h) => [h.fact.id, h.why]));
    } catch (e) { err = (err ?? '') + ' compose: ' + String(e).slice(0, 200); }
    const slim: Array<Fact & { kept: boolean; held: string }> = facts.map((f) => ({ id: f.id, computer: f.computer, idea: f.idea, step: f.step, source: f.source, group: f.group, text: f.text, kind: f.kind, seat: f.seat, kept: keptIds.has(f.id), held: held.get(f.id) ?? '' }));
    res[reg] = { facts: slim, err };
  }
  return res;
}

function uciLineToSan(fen: string, pv: readonly string[]): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const u of pv) {
    try { const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined }); out.push(mv.san); } catch { break; }
  }
  return out;
}
