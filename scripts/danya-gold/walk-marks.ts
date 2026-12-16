// THE REVIEW WALK'S MARKS: every ply of one video's game run through the
// app's own Review walk (`buildReviewSegmentsForTests` → `reviewSegmentSteps`),
// and for each ply the narration with the arrows, lines and highlights the
// board draws for it (`segmentMarks`, what the walk paints).
// The walk's inputs are built the way `src/test/danyaFactsOn.ts` builds them
// (its plyInput, read-only copy: the stored engine reads, the record's grade).
// usage: DANYA_FACTS_DIR=<bench dir> DANYA_NO_TRIES=1 tsx scripts/danya-gold/walk-marks.ts <video> <out.jsonl> [plies "1-15"]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { setMirrorKey, type MirrorKeyEntry } from '../../src/services/mirrorKey';
import { Chess } from 'chess.js';
import { linesOf, evalOf, type EngineRead } from '../../src/test/replayGame';
import { classifyMove } from '../../src/services/moveRating';
import { buildReviewSegmentsForTests, segmentMarks, type ReviewMoveInput } from '../../src/services/coachFeatureService';
import { isReviewUncapped } from '../../src/services/reviewNarrationBuild';
import { DEFAULT_STUDENT_RATING } from '../../src/services/ratingBands';
import { leadingBookPlies } from '../../src/services/bookDeparture';
import { __setLocalDbForTests } from '../../src/services/masterPlayLookup';
import { __setExplorerBookForTests } from '../../src/services/mastersContinuation';
import type { GameClock } from '../../src/services/timeTroubleDetector';
// DANYA_MIRROR_KEY: the mirror key decides what is said (mirrorKey.ts), so the marks are the ones a mirrored video draws.
if (process.env.DANYA_MIRROR_KEY && existsSync(process.env.DANYA_MIRROR_KEY)) setMirrorKey(JSON.parse(readFileSync(process.env.DANYA_MIRROR_KEY, 'utf8')) as MirrorKeyEntry[]);

const [video, out, range] = process.argv.slice(2);
const [lo, hi] = range ? range.split('-').map(Number) : [1, 9999];
const DIR = process.env.DANYA_FACTS_DIR!;
const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
type Raw = { uci: string[]; cp: number | null; mate: number | null };
const toRead = (x: Raw): EngineRead => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci });
const READS = new Map<string, EngineRead[]>();
for (const name of ['reads.jsonl', 'reads-extra.jsonl']) {
  if (!existsSync(`${DIR}/${name}`)) continue;
  for (const l of readFileSync(`${DIR}/${name}`, 'utf8').split('\n')) {
    if (!l) continue;
    try { const r = JSON.parse(l) as { fen: string; lines: Raw[] }; READS.set(key(r.fen), r.lines.filter((x) => x.uci.length).map(toRead)); } catch { /* */ }
  }
}
if (existsSync('public/data/openings-masters-db.json')) __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')) as never);
if (existsSync('public/data/masters-explorer-book.json')) __setExplorerBookForTests(JSON.parse(readFileSync('public/data/masters-explorer-book.json', 'utf8')) as never);

const seat = (JSON.parse(readFileSync(`${DIR}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>)[video];
type ClockGame = { timeControl: string | null; whiteElo: number | null; blackElo: number | null; moves: Array<{ ply: number; fen: string; san: string | null; clock: number | null }> };
const games = (JSON.parse(readFileSync(`${DIR}/clocks.json`, 'utf8')) as Record<string, ClockGame[]>)[video] ?? [];
writeFileSync(out, '');
for (const g of games) {
  const ms = g.moves.slice(1).map((m) => (m.clock == null ? null : Math.round(m.clock * 1000))) as unknown as number[];
  const sans = g.moves.slice(1).map((m) => m.san ?? '');
  const book = leadingBookPlies(sans);
  const inputs: ReviewMoveInput[] = [];
  for (let k = 0; k + 1 < g.moves.length; k += 1) {
    const fen = g.moves[k].fen; const san = g.moves[k + 1].san!;
    const c = new Chess(fen); const m = c.move(san); const fenAfter = c.fen(); const mover = m.color; const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
    const before = READS.get(key(fen)) ?? []; const after = READS.get(key(fenAfter)) ?? [];
    const top = before[0];
    const evalBefore = top ? evalOf(top) : null; const evalAfter = after[0] ? evalOf(after[0]) : null;
    const weigh = k >= book && before.length >= 2 ? linesOf(before).map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null })) : undefined;
    const q = evalBefore !== null && evalAfter !== null
      ? classifyMove({ wasBest: top?.pv?.[0] === uci, cpLoss: Math.max(0, mover === 'w' ? evalBefore - evalAfter : evalAfter - evalBefore), missedMate: null, allowedMate: null, evalBefore, evalAfter, isWhiteMove: mover === 'w' })
      : null;
    const classification: ReviewMoveInput['classification'] = q === 'inaccuracy' || q === 'mistake' || q === 'blunder' ? q : q ? 'good' : null;
    const clock: GameClock = { clockRemainingMs: ms, timeControl: g.timeControl, whiteElo: g.whiteElo, blackElo: g.blackElo, ply: k };
    inputs.push({
      ply: k + 1, san, isCoachMove: false, classification, fenAfter, ...(k === 0 ? { fenBefore: fen } : {}), clock,
      evaluation: evalAfter ?? evalBefore, preMoveEval: evalBefore,
      bestMove: top?.pv?.[0] ?? null, ...(evalBefore !== null ? { bestMoveEval: evalBefore } : {}),
      pv: { afterBest: (top?.pv ?? []).slice(1), afterPlayed: after[0]?.pv ?? [], depth: 14 },
      ...(weigh ? { weighed: { depth: 14, reads: weigh.map((r) => ({ moves: [...r.moves], evaluation: r.evaluation, mate: r.mate })) } } : {}),
    });
  }
  const t0 = Date.now();
  const segs = buildReviewSegmentsForTests(inputs, seat === 'w' ? 'white' : 'black', null, isReviewUncapped(), DEFAULT_STUDENT_RATING);
  console.log(`walk built ${segs.length} segments in ${Math.round((Date.now() - t0) / 1000)}s`);
  for (const s of segs) {
    if (s.ply < lo || s.ply > hi) continue;
    const mk = segmentMarks(s, seat === 'w' ? 'white' : 'black');
    writeFileSync(out, JSON.stringify({
      ply: s.ply, san: s.san, fenBefore: s.fenBefore, fenAfter: s.fenAfter, classification: s.classification, bestMoveUci: s.bestMoveUci,
      narration: s.narration,
      highlights: mk.highlights,
      arrows: mk.arrows.map((a) => `${a.startSquare}${a.endSquare}`),
      lines: mk.lines.map((l) => l.map((a) => `${a.startSquare}${a.endSquare}`)),
      spokenLine: (s.spokenLineArrows ?? []).map((a) => ({ uci: a.uci, fenBefore: a.fenBefore })), spokenLineSaid: s.spokenLineSaid ?? null,
      planArrows: (s.planArrows ?? []).map((a) => `${a.startSquare}${a.endSquare}`), keySquares: s.keySquares ?? [], keySquareSaid: s.keySquareSaid ?? [],
    }) + '\n', { flag: 'a' });
  }
}
console.log('DONE');
