// THE GOLD GRADE for his principles, habits, practical advice, history and
// other-game remarks: every one of his ideas of these kinds on a real board,
// with the line the lesson's own fact set produces for it (`moveThoughtFacts`,
// the same call a lesson makes), or EXCLUDED and why. Reads are saved
// Stockfish reads (depth 14, MultiPV 5), never re-run here.
// Run: DANYA_HABITS=1 npx vitest run src/services/habitMoments.gold.measure.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { moveThoughtFacts } from './moveThoughtFacts';
import { BRIEFING_LINE_PLIES } from './reviewMoveBriefing';
import { captureContextsAlong } from './pvPlayback';
import { __setLocalDbForTests } from './masterPlayLookup';
import { setOpeningPositions } from './openingPositions';
import type { AnalysisLine } from '../types';

const RUN = process.env.DANYA_HABITS === '1';
const DUMP = process.env.DANYA_HABITS_DUMP === '1';
/** Only these ideas ("1671#82,lLkq#170"), to look at a few quickly. */
const ONLY = (process.env.DANYA_HABITS_ONLY ?? '').split(',').filter(Boolean);
const KINDS = new Set(['principle', 'habit', 'practical', 'history', 'other-game']);

interface Spec { v: string; k: number; exclude?: string; miss?: string; modelTrue?: string; tasks?: string[]; expect?: string[] }
interface Fx { fenBefore: string; san: string; history: string[]; line: string[]; before: Omit<AnalysisLine, 'rank'>[]; after: Omit<AnalysisLine, 'rank'>[]; every?: Array<{ uci: string; cp: number; mate: number | null; pv: string[] }> }

describe.skipIf(!RUN)('habit moments against the transcript gold', () => {
  it('prints every idea with its line and the totals', { timeout: 600_000 }, () => {
    __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')));
    setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')));
    const spec = JSON.parse(readFileSync('scripts/danya-gold/habits-spec.json', 'utf8')) as { seats: Record<string, 'w' | 'b'>; extra: Record<string, number[]>; ideas: Spec[] };
    const fx = JSON.parse(readFileSync('src/services/__fixtures__/danyaHabits.reads.json', 'utf8')) as Record<string, Fx>;
    const texts = new Map<string, string[]>();
    const lessonOf = (key: string, seat: 'w' | 'b'): string[] => {
      const hit = texts.get(key);
      if (hit) return hit;
      const f = fx[key];
      const ply = f.history.length;
      const runs = ply > 0 ? captureContextsAlong(new Chess().fen(), [...f.history, f.san]) : [];
      const prevFen = (() => { if (ply === 0) return null; const c = new Chess(); for (const m of f.history.slice(0, -1)) c.move(m); return c.fen(); })();
      const lines = (ls: Fx['before']): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }) as AnalysisLine);
      const out = moveThoughtFacts({ studentRating: 400, register: 'live', namesPlayedMove: true, poolDepth: true, theory: true, story: true, moveReads: true, namesOpening: true,
        unpricedCredit: 'taught-line', soundPlies: null, plainThreatsSeen: false, tense: 'now', phrases: null,
        fenBefore: f.fenBefore, san: f.san, prev: runs[ply] ?? null, moverIsStudent: new Chess(f.fenBefore).turn() === seat,
        line: f.line.slice(0, BRIEFING_LINE_PLIES), history: f.history,
        theirLast: prevFen ? { fenBefore: prevFen, san: f.history[ply - 1] } : null,
        reads: { before: lines(f.before), after: lines(f.after), passBefore: [], passAfter: [], ...(f.every ? { everyAfter: { replies: f.every, rating: 1400 } } : {}) }, costCp: null } as Parameters<typeof moveThoughtFacts>[0]).map((x) => x.text);
      texts.set(key, out);
      if (DUMP) console.log(`--- ${key} ${f.san}\n  ${out.join('\n  ')}`);
      return out;
    };
    let total = 0; let produced = 0; let excluded = 0; let modelTrue = 0;
    const reg: Record<string, { on: number; got: number }> = {};
    /** The habit group proper: his principles, habits and practical advice. */
    const CORE = new Set(['principle', 'habit', 'practical']);
    const core = { on: 0, got: 0, ex: 0 };
    const byKind: Record<string, { on: number; got: number; ex: number }> = {};
    const misses: string[] = [];
    const seatOf = (v: string, key: string): 'w' | 'b' => (key.startsWith('lLkqj18') ? 'b' : spec.seats[v]);
    // The held-out game is graded by the lead, never tuned on here.
    const HELD_OUT = new Set(['KNwKz9Ssi8c.json']);
    for (const file of readdirSync('data/danya-gold-transcript').sort()) {
      if (HELD_OUT.has(file)) continue;
      const g = JSON.parse(readFileSync(`data/danya-gold-transcript/${file}`, 'utf8')) as { video: string; ideas: Array<{ fen: string | null; kind: string; idea: string }> };
      g.ideas.forEach((idea, k) => {
        const extra = spec.extra[g.video]?.includes(k) ?? false;
        if ((!KINDS.has(idea.kind) && !extra) || !idea.fen) return;
        if (ONLY.length && !ONLY.includes(`${g.video.slice(0, 4)}#${k}`)) return;
        total += 1;
        const kind = extra ? `${idea.kind} (handed over)` : idea.kind;
        const row = (byKind[kind] ??= { on: 0, got: 0, ex: 0 });
        row.on += 1;
        const isCore = CORE.has(idea.kind) && !extra;
        if (isCore) core.on += 1;
        const head = `${g.video.slice(0, 4)}#${k} [${kind}] ${idea.idea}`;
        const s = spec.ideas.find((x) => x.v === g.video && x.k === k);
        if (!s) { misses.push(head); console.log(`MISS ${head} — no spec`); return; }
        if (s.exclude) { excluded += 1; row.ex += 1; if (isCore) core.ex += 1; console.log(`EXCLUDED ${head} — ${s.exclude}`); return; }
        if (s.modelTrue) {
          // He is refuted by the engine or the model of real players: the
          // model-true version is what the app says (checked by its tasks),
          // and the idea is out of the count.
          modelTrue += 1; excluded += 1; row.ex += 1; if (isCore) core.ex += 1;
          const said = (s.tasks ?? []).flatMap((t) => lessonOf(t, seatOf(g.video, t)));
          const hit = (s.expect ?? []).map((e) => said.find((t) => new RegExp(e, 'i').test(t)));
          console.log(`MODEL-TRUE ${head} — ${s.modelTrue}${hit.length && hit.every(Boolean) ? `\n     → ${hit.join(' | ')}` : ' (no line said)'}`);
          return;
        }
        if (s.miss) { (reg[(idea as { register?: string }).register ?? 'unknown'] ??= { on: 0, got: 0 }).on += 1; misses.push(`${head} — ${s.miss}`); console.log(`MISS ${head} — ${s.miss}`); return; }
        const said = (s.tasks ?? []).flatMap((t) => lessonOf(t, seatOf(g.video, t)));
        const hits = (s.expect ?? []).map((e) => said.find((t) => new RegExp(e, 'i').test(t)));
        const rg = (reg[(idea as { register?: string }).register ?? 'unknown'] ??= { on: 0, got: 0 }); rg.on += 1;
        if (hits.every(Boolean) && hits.length > 0) { produced += 1; row.got += 1; rg.got += 1; if (isCore) core.got += 1; console.log(`OK ${head}\n     → ${[...new Set(hits)].join(' | ')}`); return; }
        misses.push(head);
        console.log(`MISS ${head}\n     wanted ${(s.expect ?? []).join(' & ')}`);
      });
    }
    const counted = total - excluded;
    console.log(`\nTOTAL on boards ${total}; excluded ${excluded}; produced ${produced}/${counted} (${Math.round((100 * produced) / Math.max(1, counted))}%)`);
    for (const [kind, r] of Object.entries(byKind)) console.log(`  ${kind}: ${r.got}/${r.on - r.ex} (excluded ${r.ex})`);
    for (const [r, v] of Object.entries(reg)) console.log(`REGISTER ${r}: ${v.got}/${v.on}`);
    console.log(`MODEL-TRUE (out of the count): ${modelTrue}`);
    console.log(`HABIT GROUP (principle + habit + practical): ${core.got}/${core.on - core.ex} (${Math.round((100 * core.got) / Math.max(1, core.on - core.ex))}%), excluded ${core.ex} of ${core.on} on boards`);
    if (misses.length) console.log(`MISSES:\n  ${misses.join('\n  ')}`);
    expect(counted).toBeGreaterThan(0);
  });
});
