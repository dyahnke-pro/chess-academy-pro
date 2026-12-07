// THE GOLD GRADE for piece-square, weakness, trade, pawn-break, king-safety,
// opening-name and "other" (plus the structural judgements the evaluation
// pass handed over): every one of his ideas of these kinds on a real board,
// with the line the lesson's own fact set produces for it (`moveThoughtFacts`,
// the same call a lesson makes), or MISS / EXCLUDED and why. Reads are saved
// Stockfish reads (depth 14, MultiPV 5), never re-run here.
// Run: DANYA_SQUARES=1 npx vitest run src/services/squareReads.gold.measure.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { moveThoughtFacts } from './moveThoughtFacts';
import { BRIEFING_LINE_PLIES } from './reviewMoveBriefing';
import { captureContextsAlong } from './pvPlayback';
import { __setLocalDbForTests } from './masterPlayLookup';
import { setOpeningPositions } from './openingPositions';
import type { AnalysisLine } from '../types';

const RUN = process.env.DANYA_SQUARES === '1';
const KINDS = new Set(['piece-square', 'weakness', 'trade', 'pawn-break', 'king-safety', 'opening-name', 'other']);
/** The structural judgements the evaluation pass handed over (by index). */
const HANDED: Record<string, readonly number[]> = { '26ZXZEiudhA': [49], '2Mys0GRUgM4': [9, 32], '475QvJRimkI': [48], '6si_sctYAS0': [1, 19, 63, 65] };

interface Spec { v: string; k: number; exclude?: string; tasks?: string[]; expect?: string[] }
interface Fx { fenBefore: string; san: string; history: string[]; line: string[]; before: Omit<AnalysisLine, 'rank'>[]; after: Omit<AnalysisLine, 'rank'>[] }

describe.skipIf(!RUN)('square reads against the transcript gold', () => {
  it('prints every idea with its line and the totals', { timeout: 600_000 }, () => {
    __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')));
    setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')));
    const spec = JSON.parse(readFileSync('scripts/danya-gold/squares-spec.json', 'utf8')) as { seats: Record<string, 'w' | 'b'>; ideas: Spec[] };
    const fx = JSON.parse(readFileSync('src/services/__fixtures__/danyaSquares.reads.json', 'utf8')) as Record<string, Fx>;
    const texts = new Map<string, string[]>();
    const lessonOf = (key: string, seat: 'w' | 'b'): string[] => {
      const hit = texts.get(key);
      if (hit) return hit;
      const f = fx[key];
      const moves = [...f.history, f.san];
      const runs = captureContextsAlong(new Chess().fen(), moves);
      const ply = f.history.length;
      const prevFen = (() => { if (ply === 0) return null; const c = new Chess(); for (const m of f.history.slice(0, -1)) c.move(m); return c.fen(); })();
      const lines = (ls: Fx['before']): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }) as AnalysisLine);
      const out = moveThoughtFacts({ studentRating: 400, register: 'live', namesPlayedMove: true, poolDepth: true, theory: true, story: true, moveReads: true, namesOpening: true,
        unpricedCredit: 'taught-line', soundPlies: null, plainThreatsSeen: false, tense: 'now', phrases: null,
        fenBefore: f.fenBefore, san: f.san, prev: runs[ply], moverIsStudent: new Chess(f.fenBefore).turn() === seat,
        line: f.line.slice(0, BRIEFING_LINE_PLIES), history: f.history,
        theirLast: prevFen ? { fenBefore: prevFen, san: f.history[ply - 1] } : null,
        reads: { before: lines(f.before), after: lines(f.after), passBefore: [], passAfter: [] }, costCp: null }).map((x) => x.text);
      texts.set(key, out);
      return out;
    };
    let total = 0; let produced = 0; let excluded = 0; let existing = 0;
    const byKind: Record<string, { on: number; got: number; ex: number }> = {};
    const misses: string[] = [];
    for (const file of readdirSync('data/danya-gold-transcript').sort()) {
      const g = JSON.parse(readFileSync(`data/danya-gold-transcript/${file}`, 'utf8')) as { video: string; ideas: Array<{ fen: string | null; kind: string; idea: string; computedBy: string[] }> };
      g.ideas.forEach((idea, k) => {
        const handed = HANDED[g.video]?.includes(k) ?? false;
        if ((!KINDS.has(idea.kind) && !handed) || !idea.fen) return;
        total += 1;
        const kind = handed ? `${idea.kind} (handed over)` : idea.kind;
        const row = (byKind[kind] ??= { on: 0, got: 0, ex: 0 });
        row.on += 1;
        const head = `${g.video.slice(0, 4)}#${k} [${kind}] ${idea.idea}`;
        const s = spec.ideas.find((x) => x.v === g.video && x.k === k);
        if (!s && idea.computedBy.length > 0) { existing += 1; produced += 1; row.got += 1; console.log(`OK(existing ${idea.computedBy.join(',')}) ${head}`); return; }
        if (!s) { misses.push(head); console.log(`MISS ${head} — no spec`); return; }
        if (s.exclude) { excluded += 1; row.ex += 1; console.log(`EXCLUDED ${head} — ${s.exclude}`); return; }
        const said = (s.tasks ?? []).flatMap((t) => lessonOf(t, spec.seats[g.video]));
        const hits = (s.expect ?? []).map((e) => said.find((t) => new RegExp(e, 'i').test(t)));
        if (hits.every(Boolean)) { produced += 1; row.got += 1; console.log(`OK ${head}\n     → ${[...new Set(hits)].join(' | ')}`); return; }
        misses.push(head);
        console.log(`MISS ${head}\n     wanted ${(s.expect ?? []).join(' & ')}`);
      });
    }
    const counted = total - excluded;
    console.log(`\nTOTAL on boards ${total}; excluded ${excluded}; produced ${produced}/${counted} (${Math.round((100 * produced) / counted)}%), of which already carried before ${existing}`);
    for (const [kind, r] of Object.entries(byKind)) console.log(`  ${kind}: ${r.got}/${r.on - r.ex} (excluded ${r.ex})`);
    if (misses.length) console.log(`MISSES:\n  ${misses.join('\n  ')}`);
    expect(counted).toBeGreaterThan(0);
  });
});
