// THE DANYA BENCHMARK, DELTA (WO-DANYA-COMPUTERS, 2026-12-07): the facts the
// computers built after the "before" run add, move by move, without rerunning
// the whole pool — the computers changed here (`evalWords`' turning point,
// `queenChased`' exposed queen) on every benchmark move. Rows go to
// audit-reports/danya-benchmark-delta.jsonl in the facts-row shape (a fact
// the composer never saw has kept=false: the delta measures CALCULATED).
//   DANYA_BENCHMARK=1 npx vitest run src/services/danyaBenchmarkDelta.measure.test.ts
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
  const items = JSON.parse(readFileSync(`${DIR}/items.json`, 'utf8')) as Array<{ id: string; student: 'w' | 'b'; moves: Array<{ role: string; history: string[] | null; fenBefore: string; san: string; fenAfter: string }> }>;
  const out: string[] = [];
  for (const it2 of items) {
    const moves: unknown[] = [];
    for (const m of it2.moves) {
      const facts: Array<{ computer: string; text: string; kept: boolean; held: string }> = [];
      const before = linesOf(reads.get(key(m.fenBefore)) ?? []);
      const after = linesOf(reads.get(key(m.fenAfter)) ?? []);
      if (before.length) {
        for (const reg of ['live', 'review'] as const) {
          for (const f of readBoardAll('evalWords', { words: { fenBefore: m.fenBefore, san: m.san, moverIsStudent: m.fenBefore.split(' ')[1] === it2.student, tense: reg === 'live' ? 'now' : 'past', namesPlayedMove: true }, student: it2.student, before, after, priorCostsCp: null } as never)) {
            if (/turn/.test(f.text)) facts.push({ computer: 'evalWords', text: f.text, kept: false, held: 'delta' });
          }
        }
      }
      if (m.history) {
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
  writeFileSync('audit-reports/danya-benchmark-delta.jsonl', out.join('\n') + '\n');
  console.log('delta rows', out.length);
}, 3_600_000);
