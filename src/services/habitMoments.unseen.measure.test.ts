// GENERALITY: every habitMoments kind over the boards of unseen bank videos
// (not the gold games), fires per 100 boards against the gold boards, and a
// seeded sample of each kind's sentences to check by hand.
// Run: DANYA_HABITS_UNSEEN=/tmp/h4/unseen.json npx vitest run src/services/habitMoments.unseen.measure.test.ts
import { describe, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { habitMoments, type HabitMoment } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import { __setLocalDbForTests } from './masterPlayLookup';
import type { AnalysisLine } from '../types';

const PATH = process.env.DANYA_HABITS_UNSEEN ?? '';
interface Row { v?: string; ply?: number; fenBefore: string; san: string; history: string[]; before: Omit<AnalysisLine, 'rank'>[]; after: Omit<AnalysisLine, 'rank'>[] }
const lines = (ls: Row['before']): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }) as AnalysisLine);

describe.skipIf(!PATH)('habitMoments on unseen videos', () => {
  it('rates and samples', { timeout: 900_000 }, () => {
    __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')));
    const unseen = JSON.parse(readFileSync(PATH, 'utf8')) as Row[];
    const gold = Object.values(JSON.parse(readFileSync('src/services/__fixtures__/danyaHabits.reads.json', 'utf8')) as Record<string, Row>);
    const count = (rows: Row[]): { n: number; by: Map<string, Array<{ r: Row; m: HabitMoment; seat: string }>> } => {
      const by = new Map<string, Array<{ r: Row; m: HabitMoment; seat: string }>>();
      let n = 0;
      for (const r of rows) for (const seat of ['w', 'b'] as const) {
        n++;
        let ms: HabitMoment[] = [];
        try { ms = habitMoments({ fenBefore: r.fenBefore, san: r.san, history: r.history, student: seat, before: lines(r.before), after: lines(r.after) }); } catch { ms = []; }
        for (const m of ms) { const a = by.get(m.kind) ?? []; a.push({ r, m, seat }); by.set(m.kind, a); }
      }
      return { n, by };
    };
    const u = count(unseen); const g = count(gold);
    const kinds = [...new Set([...u.by.keys(), ...g.by.keys()])].sort();
    console.log(`unseen boards x seats ${u.n}, gold ${g.n}`);
    const out: Record<string, unknown> = {};
    for (const k of kinds) {
      const ur = (100 * (u.by.get(k)?.length ?? 0)) / u.n; const gr = (100 * (g.by.get(k)?.length ?? 0)) / g.n;
      console.log(`RATE ${k.padEnd(20)} unseen ${ur.toFixed(1).padStart(5)}/100  gold ${gr.toFixed(1).padStart(5)}/100`);
      const all = u.by.get(k) ?? [];
      // seeded sample of 5
      const pick = all.filter((_, i) => i % Math.max(1, Math.floor(all.length / 5)) === 0).slice(0, 5);
      out[k] = pick.map(({ r, m, seat }) => ({ v: r.v, ply: r.ply, seat, fen: r.fenBefore, san: r.san, text: renderHabitMoment(m, r.san, `${r.v}:${r.ply}`), m }));
    }
    writeFileSync('/tmp/h4/samples.json', JSON.stringify(out, null, 1));
  });
});
