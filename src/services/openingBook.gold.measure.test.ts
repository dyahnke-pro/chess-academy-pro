// THE GOLD GRADE for the opening book (main move, book move, heavy theory, a
// line grown popular, the opening's name): every one of his book ideas with
// the lines the lesson's own fact set produces (`moveThoughtFacts`), or MISS.
// The book is the shipped masters file + the TWIC continuations + the explorer
// book (`scripts/theory/fetch-explorer-book.mjs`); no engine is read here.
// Run: DANYA_BOOK=1 npx vitest run src/services/openingBook.gold.measure.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { Chess } from 'chess.js';
import { moveThoughtFacts } from './moveThoughtFacts';
import { captureContextsAlong } from './pvPlayback';
import { __setLocalDbForTests } from './masterPlayLookup';
import { __setContinuationsForTests, __setExplorerBookForTests } from './mastersContinuation';
import { setOpeningPositions } from './openingPositions';
import { BRIEFING_LINE_PLIES } from './reviewMoveBriefing';
import type { AnalysisLine } from '../types';

const rank = (ls: readonly AnalysisLine[]): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }) as AnalysisLine);

const RUN = process.env.DANYA_BOOK === '1';
interface Spec { v: string; k: number; idea: string; nomove?: boolean; fenBefore?: string; san?: string; history?: string[]; expect?: string[]; exclude?: string }

export function loadBook(): void {
  __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')));
  __setContinuationsForTests(JSON.parse(readFileSync('public/data/masters-continuations.json', 'utf8')).positions);
  if (existsSync('public/data/masters-explorer-book.json')) __setExplorerBookForTests(JSON.parse(readFileSync('public/data/masters-explorer-book.json', 'utf8')));
  setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')));
}

export function lessonLines(s: Spec, seat: 'w' | 'b', reads?: { line: string[]; before: AnalysisLine[]; after: AnalysisLine[]; passAfter: AnalysisLine[] }): string[] {
  const history = s.history ?? [];
  const ply = history.length;
  const runs = ply > 0 ? captureContextsAlong(new Chess().fen(), [...history, s.san as string]) : [];
  const prevFen = (() => { if (ply === 0) return null; const c = new Chess(); for (const m of history.slice(0, -1)) c.move(m); return c.fen(); })();
  return moveThoughtFacts({ studentRating: 400, register: 'live', namesPlayedMove: true, poolDepth: true, theory: true, story: true, moveReads: true, namesOpening: true,
    unpricedCredit: 'taught-line', soundPlies: null, plainThreatsSeen: false, tense: 'now', phrases: null,
    fenBefore: s.fenBefore as string, san: s.san as string, prev: runs[ply] ?? null, moverIsStudent: new Chess(s.fenBefore).turn() === seat,
    line: reads ? reads.line.slice(0, BRIEFING_LINE_PLIES) : [], history,
    theirLast: prevFen ? { fenBefore: prevFen, san: history[ply - 1] } : null,
    reads: reads ? { before: rank(reads.before), after: rank(reads.after), passBefore: [], passAfter: rank(reads.passAfter) } : { before: [], after: [], passBefore: [], passAfter: [] }, costCp: null }).map((x) => x.text);
}

describe.skipIf(!RUN)('the opening book against the transcript gold', () => {
  it('prints every idea with its lines and the totals', { timeout: 600_000 }, () => {
    loadBook();
    const file = JSON.parse(readFileSync('scripts/danya-gold/book-spec.json', 'utf8')) as { seats: Record<string, 'w' | 'b'>; ideas: Spec[] };
    let counted = 0; let produced = 0; let excluded = 0;
    for (const s of file.ideas) {
      const head = `${s.v.slice(0, 4)}#${s.k} ${s.idea}`;
      if (s.exclude) { excluded += 1; console.log(`EXCLUDED ${head} — ${s.exclude}`); continue; }
      if (s.nomove || !s.fenBefore) { console.log(`NO-BOARD ${head}`); continue; }
      counted += 1;
      const said = lessonLines(s, file.seats[s.v]);
      const hits = (s.expect ?? []).map((e) => said.find((t) => new RegExp(e, 'i').test(t)));
      if (s.expect && s.expect.length > 0 && hits.every(Boolean)) { produced += 1; console.log(`OK ${head}\n     → ${[...new Set(hits)].join(' | ')}${process.env.DANYA_BOOK_ALL === '1' ? `\n     said: ${said.join(' / ')}` : ''}`); continue; }
      console.log(`MISS ${head} [${s.san} on ${s.fenBefore}]\n     wanted ${(s.expect ?? []).join(' & ')}\n     said: ${said.join(' / ')}`);
    }
    console.log(`\nTOTAL ${counted + excluded}; excluded ${excluded}; produced ${produced}/${counted} (${Math.round((100 * produced) / Math.max(1, counted))}%)`);
    expect(counted).toBeGreaterThan(0);

    // THE RECOVERED BOARDS (1671V8LrEwk, the recap after …b6): each idea on
    // the board of the game move it names, with saved Stockfish reads.
    const fxFile = 'src/services/__fixtures__/danyaRecovered.reads.json';
    if (!existsSync(fxFile)) return;
    const fx = JSON.parse(readFileSync(fxFile, 'utf8')) as Record<string, Spec & { line: string[]; before: AnalysisLine[]; after: AnalysisLine[]; passAfter: AnalysisLine[] }>;
    let rOk = 0; let rAll = 0;
    for (const r of (file as unknown as { recovered: Array<{ v: string; k: number; task: string; expect: string[] }> }).recovered ?? []) {
      const f = fx[r.task]; if (!f) continue;
      rAll += 1;
      const g = JSON.parse(readFileSync(`data/danya-gold-transcript/${r.v}.json`, 'utf8')) as { ideas: Array<{ idea: string }> };
      const said = lessonLines({ ...f, v: r.v, k: r.k, idea: '' }, file.seats[r.v], f);
      const hits = r.expect.map((e) => said.find((t) => new RegExp(e, 'i').test(t)));
      const head = `REC 1671#${r.k} ${g.ideas[r.k].idea} [${f.san} on ${f.fenBefore}]`;
      if (hits.every(Boolean)) { rOk += 1; console.log(`OK ${head}\n     → ${[...new Set(hits)].join(' | ')}\n     said: ${said.join(' / ')}`); }
      else console.log(`MISS ${head}\n     said: ${said.join(' / ')}`);
    }
    console.log(`\nRECOVERED produced ${rOk}/${rAll} (by the regex; read the lines)`);
  });
});
