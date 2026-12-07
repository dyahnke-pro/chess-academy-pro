// THE DANYA BENCHMARK, DELTA (WO-DANYA-COMPUTERS, 2026-12-07): the facts the
// computers built after the "before" run add, move by move, without rerunning
// the whole pool — the computers changed here (`evalWords`' turning point,
// `queenChased`' exposed queen) on every benchmark move. Rows go to
// audit-reports/danya-benchmark-delta.jsonl in the facts-row shape (a fact
// the composer never saw has kept=false: the delta measures CALCULATED).
//   DANYA_BENCHMARK=1 [DANYA_DELTA=practical,…] [DANYA_DELTA_KINDS=practical,…]
//     [DANYA_DELTA_OUT=…] npx vitest run src/services/danyaBenchmarkDelta.measure.test.ts
// DANYA_DELTA picks the computers (default: turning,queen); DANYA_DELTA_KINDS
// keeps only the ideas of those kinds (a filtered run, minutes not hours).
import { it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { readBoardAll } from './boardComputers';
import { linesOf, type EngineRead } from '../test/replayGame';

const DIR = 'data/danya-build-benchmark';
const RUN = process.env.DANYA_BENCHMARK === '1' && existsSync(`${DIR}/items.json`);
const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

it.runIf(RUN)('delta: the new computers on every benchmark move', () => {
  const reads = new Map<string, EngineRead[]>();
  for (const l of readFileSync(`${DIR}/reads.jsonl`, 'utf8').split('\n')) {
    if (!l) continue;
    try {
      const r = JSON.parse(l) as { fen: string; lines: Array<{ uci: string[]; cp: number | null; mate: number | null }> };
      reads.set(key(r.fen), r.lines.filter((x) => x.uci.length).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci })));
    } catch { /* skip */ }
  }
  const all = JSON.parse(readFileSync(`${DIR}/items.json`, 'utf8')) as Array<{ id: string; kind: string; student: 'w' | 'b'; moves: Array<{ role: string; history: string[] | null; fenBefore: string; san: string; fenAfter: string }> }>;
  const which = new Set((process.env.DANYA_DELTA ?? 'turning,queen').split(','));
  const kinds = new Set((process.env.DANYA_DELTA_KINDS ?? '').split(',').filter(Boolean));
  const items = kinds.size ? all.filter((x) => kinds.has(x.kind)) : all;
  const rawLines = new Map<string, Array<{ uci: string[]; cp: number | null; mate: number | null }>>();
  for (const l of readFileSync(`${DIR}/reads.jsonl`, 'utf8').split('\n')) {
    if (!l) continue;
    try { const r = JSON.parse(l) as { fen: string; lines: Array<{ uci: string[]; cp: number | null; mate: number | null }> }; rawLines.set(key(r.fen), r.lines); } catch { /* skip */ }
  }
  // StockfishAnalysis topLines from a read (reads.jsonl is White's view, as topLines are).
  const topLinesOf = (fen: string): Array<{ rank: number; evaluation: number; mate: number | null; moves: string[] }> =>
    (rawLines.get(key(fen)) ?? []).filter((x) => x.uci.length).map((x, i) => ({ rank: i + 1, evaluation: x.cp ?? 0, mate: x.mate, moves: x.uci }));
  const out: string[] = [];
  for (const it2 of items) {
    const moves: unknown[] = [];
    for (const m of it2.moves) {
      const facts: Array<{ computer: string; text: string; kept: boolean; held: string }> = [];
      const before = linesOf(reads.get(key(m.fenBefore)) ?? []);
      const after = linesOf(reads.get(key(m.fenAfter)) ?? []);
      if (which.has('practical')) {
        for (const fen of [m.fenBefore, m.fenAfter]) {
          const topLines = topLinesOf(fen);
          if (topLines.length < 3) continue;
          const mover = fen.split(' ')[1] as 'w' | 'b';
          for (const f of readBoardAll('criticalMoment', { fen, topLines, mover, studentToMove: mover === it2.student, ply: 0, anchor: null, critical: false, rating: 1500 } as never)) {
            if (f.claims.some((c) => c.startsWith('practical:'))) facts.push({ computer: 'practicalRead', text: f.text, kept: false, held: 'delta' });
          }
        }
      }
      if (which.has('queenOut') && m.history && after.length) {
        for (const f of readBoardAll('boardJudgements', { words: { fenBefore: m.fenBefore, san: m.san, moverIsStudent: m.fenBefore.split(' ')[1] === it2.student, tense: 'now', namesPlayedMove: true }, student: it2.student, history: m.history, after, passAfter: [] } as never)) {
          if (f.claims.some((c) => c.endsWith(':queen-out'))) facts.push({ computer: 'boardJudgements', text: f.text, kept: false, held: 'delta' });
        }
      }
      if (before.length && which.has('turning')) {
        for (const reg of ['live', 'review'] as const) {
          for (const f of readBoardAll('evalWords', { words: { fenBefore: m.fenBefore, san: m.san, moverIsStudent: m.fenBefore.split(' ')[1] === it2.student, tense: reg === 'live' ? 'now' : 'past', namesPlayedMove: true }, student: it2.student, before, after, priorCostsCp: null } as never)) {
            if (/turn/.test(f.text)) facts.push({ computer: 'evalWords', text: f.text, kept: false, held: 'delta' });
          }
        }
      }
      if (m.history && which.has('queen')) {
        try {
          const c = new Chess(); for (const x of m.history) c.move(x);
          if (key(c.fen()) === key(m.fenBefore)) {
            for (const f of readBoardAll('queenChased', { history: m.history, fenBefore: m.fenBefore, san: m.san, student: it2.student })) facts.push({ computer: 'queenChased', text: f.text, kept: false, held: 'delta' });
          }
        } catch { /* skip */ }
      }
      if (facts.length) moves.push({ role: m.role, san: m.san, fenBefore: m.fenBefore, live: { facts }, review: { facts: [] } });
    }
    if (moves.length) out.push(JSON.stringify({ id: it2.id, moves }));
  }
  writeFileSync(process.env.DANYA_DELTA_OUT ?? 'audit-reports/danya-benchmark-delta.jsonl', out.join('\n') + '\n');
  console.log('delta rows', out.length);
}, 3_600_000);
