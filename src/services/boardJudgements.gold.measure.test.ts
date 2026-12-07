// THE GOLD GRADE for the board judgements (development and time, passivity,
// a healthy structure, a safe king, a decisive threat, pressure on a wing):
// every one of his ideas of these kinds, with the line the lesson's own fact
// set produces (`moveThoughtFacts`, the call a lesson makes), or MISS /
// EXCLUDED and why. Reads are saved Stockfish reads (depth 16, MultiPV 5, and
// the null-move read after the move), never re-run here.
// Run: DANYA_JUDGE=1 npx vitest run src/services/boardJudgements.gold.measure.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { moveThoughtFacts } from './moveThoughtFacts';
import { BRIEFING_LINE_PLIES } from './reviewMoveBriefing';
import { captureContextsAlong } from './pvPlayback';
import { __setLocalDbForTests } from './masterPlayLookup';
import { setOpeningPositions } from './openingPositions';
import type { AnalysisLine } from '../types';

const RUN = process.env.DANYA_JUDGE === '1';
interface Spec { v: string; k: number; exclude?: string; tasks?: string[]; expect?: string[]; fixture?: string }
interface Fx { fenBefore: string; san: string; history: string[]; line: string[]; before: Omit<AnalysisLine, 'rank'>[]; after: Omit<AnalysisLine, 'rank'>[]; passAfter?: Omit<AnalysisLine, 'rank'>[] }

describe.skipIf(!RUN)('board judgements against the transcript gold', () => {
  it('prints every idea with its line and the totals', { timeout: 600_000 }, () => {
    __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')));
    setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')));
    const spec = JSON.parse(readFileSync('scripts/danya-gold/judge-spec.json', 'utf8')) as { seats: Record<string, 'w' | 'b'>; ideas: Spec[] };
    const fixtures: Record<string, Record<string, Fx>> = {
      danyaJudge: JSON.parse(readFileSync('src/services/__fixtures__/danyaJudge.reads.json', 'utf8')),
      danyaSquares: JSON.parse(readFileSync('src/services/__fixtures__/danyaSquares.reads.json', 'utf8')),
    };
    const lines = (ls: Fx['before']): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }) as AnalysisLine);
    const lessonOf = (f: Fx, seat: 'w' | 'b'): string[] => {
      const ply = f.history.length;
      const runs = ply > 0 ? captureContextsAlong(new Chess().fen(), [...f.history, f.san]) : [];
      const prevFen = (() => { if (ply === 0) return null; const c = new Chess(); for (const m of f.history.slice(0, -1)) c.move(m); return c.fen(); })();
      return moveThoughtFacts({ studentRating: 400, register: 'live', namesPlayedMove: true, poolDepth: true, theory: true, story: true, moveReads: true, namesOpening: true,
        unpricedCredit: 'taught-line', soundPlies: null, plainThreatsSeen: false, tense: 'now', phrases: null,
        fenBefore: f.fenBefore, san: f.san, prev: runs[ply] ?? null, moverIsStudent: new Chess(f.fenBefore).turn() === seat,
        line: f.line.slice(0, BRIEFING_LINE_PLIES), history: f.history,
        theirLast: prevFen ? { fenBefore: prevFen, san: f.history[ply - 1] } : null,
        reads: { before: lines(f.before), after: lines(f.after), passBefore: [], passAfter: lines(f.passAfter ?? []) }, costCp: null }).map((x) => x.text);
    };
    let counted = 0; let produced = 0; let excluded = 0;
    for (const s of spec.ideas) {
      const g = JSON.parse(readFileSync(`data/danya-gold-transcript/${s.v}.json`, 'utf8')) as { ideas: Array<{ fen: string | null; idea: string }> };
      const idea = g.ideas[s.k];
      const head = `${s.v.slice(0, 4)}#${s.k} ${idea.idea} [${idea.fen}]`;
      if (s.exclude) { excluded += 1; console.log(`EXCLUDED ${head} — ${s.exclude}`); continue; }
      counted += 1;
      const said = (s.tasks ?? []).flatMap((t) => lessonOf(fixtures[s.fixture ?? 'danyaJudge'][t], spec.seats[s.v]));
      const hits = (s.expect ?? []).map((e) => said.find((t) => new RegExp(e, 'i').test(t)));
      if (hits.every(Boolean)) { produced += 1; console.log(`OK ${head}\n     → ${[...new Set(hits)].join(' | ')}`); continue; }
      console.log(`MISS ${head}\n     wanted ${(s.expect ?? []).join(' & ')}\n     said: ${said.join(' / ')}`);
    }
    console.log(`\nTOTAL ${counted + excluded}; excluded ${excluded}; produced ${produced}/${counted} (${Math.round((100 * produced) / counted)}%)`);
    expect(counted).toBeGreaterThan(0);
  });
});
