// THE NEED-14-16 HARNESS (computers #14–#16, 2026-12-08): his practical,
// principle and habit ideas the benchmark found no computer for. Runs
// `habitMoments` and `practicalRead` straight on each idea's moves (the
// benchmark's own items and saved reads, no lesson pool, seconds not hours),
// and counts how often each kind fires over every game move that has reads.
//   DANYA_NEED=1 [DANYA_NEED_IDS=a#1,b#2] [DANYA_NEED_FIRES=1] npx vitest run src/services/habitNeed.measure.test.ts
import { it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import { linesOf, type EngineRead } from '../test/replayGame';
import { __setLocalDbForTests } from './masterPlayLookup';
import { setOpeningPositions } from './openingPositions';
import { defendsBoth, missedDefendsBoth } from './practicalReads';

const DIR = 'data/danya-build-benchmark';
const RUN = process.env.DANYA_NEED === '1' && existsSync(`${DIR}/items.json`);
const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

interface BenchMove { role: string; history: string[] | null; fenBefore: string; san: string; fenAfter: string }
interface Item { id: string; student: 'w' | 'b'; moves: BenchMove[] }

function loadReads(): Map<string, EngineRead[]> {
  const out = new Map<string, EngineRead[]>();
  for (const l of readFileSync(`${DIR}/reads.jsonl`, 'utf8').split('\n')) {
    if (!l) continue;
    try {
      const r = JSON.parse(l) as { fen: string; lines: Array<{ uci: string[]; cp: number | null; mate: number | null }> };
      out.set(key(r.fen), r.lines.filter((x) => x.uci.length > 0).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci })));
    } catch { /* skip */ }
  }
  return out;
}

function habitsOn(fenBefore: string, san: string, history: readonly string[], student: 'w' | 'b', reads: Map<string, EngineRead[]>): Array<{ kind: string; text: string }> | null {
  const before = reads.get(key(fenBefore));
  let fenAfter: string;
  try { const c = new Chess(fenBefore); c.move(san); fenAfter = c.fen(); } catch { return null; }
  const after = reads.get(key(fenAfter));
  if (!before?.length || !after) return null;
  const hm = habitMoments({ fenBefore, san, history, student, before: linesOf(before), after: linesOf(after) })
    .map((m) => ({ kind: m.kind, text: renderHabitMoment(m, san, key(fenBefore)) }));
  // the structure reads this build extended (practicalReads), on the student's move
  const mover = fenBefore.split(' ')[1] as 'w' | 'b';
  const sgn = mover === 'w' ? 1 : -1;
  const ev = (r: EngineRead): number => (r.mate != null ? (r.mate > 0 ? 10000 : -10000) : (r.cp ?? 0));
  const cpLoss = Math.max(0, sgn * ev(before[0]) - (after[0] ? sgn * ev(after[0]) : sgn * ev(before[0])));
  if (mover === student) {
    for (const [kind, f] of [['defends-both', defendsBoth], ['missed-defends-both', missedDefendsBoth]] as const) {
      const r = f(fenBefore, san, student, cpLoss);
      if (r) hm.push({ kind, text: r.text });
    }
  }
  return hm;
}

it.runIf(RUN)('need-14-16: what habitMoments says on each idea\'s moves, and fire counts', { timeout: 3600_000 }, () => {
  __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')));
  setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')) as Record<string, [string, number]>);
  const reads = loadReads();
  const items = JSON.parse(readFileSync(`${DIR}/items.json`, 'utf8')) as Item[];
  const byId = new Map(items.map((i) => [i.id, i]));
  const need = JSON.parse(readFileSync(`${DIR}/need-14-16.json`, 'utf8')) as Array<{ id: string; kind: string; idea: string }>;
  const only = new Set((process.env.DANYA_NEED_IDS ?? '').split(',').filter(Boolean));
  const watch = new Set((process.env.DANYA_NEED_KINDS ?? '').split(',').filter(Boolean));
  for (const n of need) {
    if (only.size && !only.has(n.id)) continue;
    const it2 = byId.get(n.id);
    if (!it2) continue;
    const lines: string[] = [];
    for (const m of it2.moves) {
      const h = habitsOn(m.fenBefore, m.san, m.history ?? [], it2.student, reads);
      const hits = (h ?? []).filter((x) => watch.size === 0 || watch.has(x.kind));
      if (hits.length) lines.push(`  ${m.role} ${m.san}: ${hits.map((x) => `[${x.kind}] ${x.text}`).join(' | ')}`);
    }
    if (lines.length || only.size) console.log(`${n.id} (${n.kind}) ${n.idea}\n${lines.join('\n')}`);
  }
  if (process.env.DANYA_NEED_FIRES !== '1') return;
  // FIRE COUNTS over every game move that has both reads.
  const games = JSON.parse(readFileSync(`${DIR}/games.json`, 'utf8')) as Record<string, string[][]>;
  const seat = new Map(items.map((i) => [i.id.split('#')[0], i.student]));
  const fires: Record<string, number> = {};
  let moves = 0;
  const examples: Record<string, string> = {};
  for (const [v, gs] of Object.entries(games)) {
    for (const g of gs) {
      const c = new Chess();
      for (let k = 0; k < g.length; k++) {
        const fb = c.fen();
        const h = habitsOn(fb, g[k], g.slice(0, k), seat.get(v) ?? 'w', reads);
        try { c.move(g[k]); } catch { break; }
        if (!h) continue;
        moves++;
        for (const x of h) { fires[x.kind] = (fires[x.kind] ?? 0) + 1; if (watch.has(x.kind)) console.log(`FIRE ${v}:${k} ${g[k]} ${x.text}`); examples[x.kind] ??= `${v}:${k} ${g[k]} ${x.text}`; }
      }
    }
  }
  console.log(`moves read: ${moves}`);
  for (const [k, n] of Object.entries(fires).sort((a, b) => b[1] - a[1])) console.log(`${k}: ${n}`);
});
