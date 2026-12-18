// THE DANYA BENCHMARK, DELTA 2 (WO-DANYA-COMPUTERS, 2026-12-07): the second
// computer builder's changes (why-not-move, tactic-found, move-purpose, plan)
// read on every benchmark move, without rerunning the whole pool. Rows go to
// audit-reports/danya-benchmark-delta2<DELTA_TAG>.jsonl in the facts-row shape; merged
// with a full run's rows they are graded by scripts/danya-gold/bench-hand.py.
//   DANYA_BENCHMARK=1 npx vitest run src/services/danyaBenchmarkDelta2.measure.test.ts
import { it } from 'vitest';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { readBoardAll } from './boardComputers';
import { linesOf, type EngineRead } from '../test/replayGame';
import { withPlayedRead } from './moveThoughtFacts';
import type { WeighRead } from './weighedMoves';
import { DEFAULT_STUDENT_RATING } from './ratingBands';
import { pinnedCaptures } from './pinnedCaptures';
import { renderPinnedCapture } from './teachingSentence';

const DIR = 'data/danya-build-benchmark';
const COMPUTERS = new Set((process.env.DELTA_COMPUTERS ?? 'whyNotMove,pinnedCaptures').split(','));
const RUN = process.env.DANYA_BENCHMARK === '1' && existsSync(`${DIR}/items.json`);
const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

type Fact = { computer: string; text: string; kept: boolean; held: string };

it.runIf(RUN)('delta 2: the changed computers on every benchmark move', { timeout: 3600_000 }, () => {
  const reads = new Map<string, EngineRead[]>();
  for (const l of readFileSync(`${DIR}/reads.jsonl`, 'utf8').split('\n')) {
    if (!l) continue;
    try {
      const r = JSON.parse(l) as { fen: string; lines: Array<{ uci: string[]; cp: number | null; mate: number | null }> };
      reads.set(key(r.fen), r.lines.filter((x) => x.uci.length).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci })));
    } catch { /* skip */ }
  }
  const kinds = new Set((process.env.DANYA_KINDS ?? '').split(',').filter(Boolean));
  const items = (JSON.parse(readFileSync(`${DIR}/items.json`, 'utf8')) as Array<{ id: string; kind: string; student: 'w' | 'b'; moves: Array<{ role: string; history: string[] | null; fenBefore: string; san: string; fenAfter: string }> }>).filter((i) => kinds.size === 0 || kinds.has(i.kind));
  const only = new Set((process.env.DANYA_BENCHMARK_IDS ?? '').split(',').filter(Boolean));
  const out: string[] = [];
  let n = 0;
  mkdirSync('audit-reports', { recursive: true });
  const weigh = (ls: ReturnType<typeof linesOf>): readonly WeighRead[] | null => (ls.length >= 2 ? ls.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: l.earlier?.moves ?? null })) : null);
  for (const it2 of items) {
    if (only.size && !only.has(it2.id)) continue;
    const moves: unknown[] = [];
    for (const m of it2.moves) {
      const facts: Fact[] = [];
      const before = linesOf(reads.get(key(m.fenBefore)) ?? []);
      const after = linesOf(reads.get(key(m.fenAfter)) ?? []);
      let theirLast: { fenBefore: string; san: string } | null = null;
      if (m.history && m.history.length) {
        try { const c = new Chess(); for (let k = 0; k < m.history.length; k++) { const fb = c.fen(); const mv = c.move(m.history[k]); if (k === m.history.length - 1) theirLast = { fenBefore: fb, san: mv.san }; } } catch { theirLast = null; }
      }
      const wb = weigh(before);
      if (COMPUTERS.has('pinnedCaptures')) {
        let arrived: string | null = null;
        try { arrived = new Chess(m.fenBefore).move(m.san).to; } catch { arrived = null; }
        for (const c of pinnedCaptures(m.fenAfter, arrived)) facts.push({ computer: 'lineTactics', text: renderPinnedCapture(c.data, it2.student), kept: false, held: 'delta' });
      }
      if (COMPUTERS.has('moveFundamentals')) {
        for (const tense of ['now', 'past'] as const) {
          for (const f of readBoardAll('moveFundamentals', { words: { fenBefore: m.fenBefore, san: m.san, moverIsStudent: m.fenBefore.split(' ')[1] === it2.student, tense, namesPlayedMove: true }, follow: [] } as never)) {
            if (/square away from|while it is free/.test(f.text)) facts.push({ computer: 'computeMoveFundamentals', text: f.text, kept: false, held: 'delta' });
          }
        }
      }
      if (COMPUTERS.has('boardPlans')) {
        for (const fen of [m.fenBefore, m.fenAfter]) for (const f of readBoardAll('boardPlans', { fen, student: it2.student, withTrump: true, planOwnsBreaks: true })) if (/rook belongs behind/.test(f.text)) facts.push({ computer: 'boardPlanFacts', text: f.text, kept: false, held: 'delta' });
      }
      if (COMPUTERS.has('whyNotMove')) for (const f of readBoardAll('whyNotMove', { fen: m.fenBefore, student: it2.student, rating: DEFAULT_STUDENT_RATING, reads: withPlayedRead(wb, m.fenBefore, m.san, after[0] ?? null), played: m.san, priorMove: theirLast, next: null })) {
        facts.push({ computer: 'whyNotMove', text: f.text, kept: false, held: 'delta' });
      }
      if (facts.length) moves.push({ role: m.role, san: m.san, fenBefore: m.fenBefore, live: { facts }, review: { facts: [] } });
    }
    if (moves.length) out.push(JSON.stringify({ id: it2.id, moves }));
    if (++n % 25 === 0) writeFileSync(`audit-reports/danya-benchmark-delta2${process.env.DELTA_TAG ?? ''}.partial.jsonl`, `${out.join('\n')}\n# ${n}/${items.length}\n`);
  }
  mkdirSync('audit-reports', { recursive: true });
  writeFileSync(`audit-reports/danya-benchmark-delta2${process.env.DELTA_TAG ?? ''}.jsonl`, out.join('\n') + '\n');
  console.log('delta2 rows', out.length);
});
