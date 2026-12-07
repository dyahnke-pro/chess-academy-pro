// THE TRANSCRIPT GOLD, PLAN KINDS (2026-12-06): for every plan / plan-change
// idea on a real board in the five hand-labelled games, the lines our
// computers say on that board (and on the board after the move he is talking
// about), graded against the idea's own claim by the table in
// `scripts/danya-gold/plan-gold.ts`. Prints each idea, its board, the line that carries it
// (or MISS and why), and the totals. Run:
//   PLAN_GOLD=1 npx vitest run src/services/planIdeas.gold.measure.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { readBoardAll } from './boardComputers';
import { PLAN_GOLD } from '../../scripts/danya-gold/plan-gold';
import reads from './planIdeas.reads.json';
import priors from './planIdeas.priors.json';

type Line = { moves: string[]; cp: number | null; mate: number | null };
const READS = reads as Record<string, Line[]>;
const PRIORS = priors as Record<string, { fenBefore: string; san: string }>;
const DIR = 'data/danya-gold-transcript';

describe.runIf(process.env.PLAN_GOLD === '1')('plan ideas against the transcript gold', () => {
  it('prints every plan idea and the totals', () => {
    let onBoard = 0; let covered = 0; let excluded = 0;
    const rows: string[] = [];
    for (const f of readdirSync(DIR).sort()) {
      const video = f.replace(/\.json$/, '');
      const gold = JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as { ideas: Array<{ fen: string | null; san: string | null; idea: string; kind: string; computedBy: string[] }> };
      gold.ideas.forEach((x, i) => {
        if ((x.kind !== 'plan' && x.kind !== 'plan-change') || !x.fen) return;
        onBoard += 1;
        const entry = PLAN_GOLD[`${video}:${i}`];
        if (entry && 'exclude' in entry) { excluded += 1; rows.push(`EXCL ${video}:${i} ${x.idea}\n     board ${x.fen}\n     reason: ${entry.exclude}`); return; }
        if (x.computedBy.length) { covered += 1; rows.push(`HAD  ${video}:${i} ${x.idea}\n     already: ${x.computedBy.join(', ')}`); return; }
        // A gold board that is not the one the idea is about is replaced by the
        // video bank's board for that moment (the entry's `board`).
        const fen = entry && 'board' in entry && entry.board ? entry.board : x.fen;
        const boards: Array<{ fen: string; prior: { fenBefore: string; san: string } | null }> = [{ fen, prior: PRIORS[fen] ?? null }];
        try { const c = new Chess(fen); if (x.san) { c.move(x.san); boards.push({ fen: c.fen(), prior: { fenBefore: fen, san: x.san } }); } } catch { /* a move of another board */ }
        const texts: string[] = [];
        for (const b of boards) for (const student of ['w', 'b'] as const) {
          for (const fct of readBoardAll('planIdeas', { fen: b.fen, prior: b.prior, lines: READS[b.fen] ?? [], priorLines: b.prior ? READS[b.prior.fenBefore] ?? [] : [], student })) texts.push(fct.text);
          // An idea another computer already carries on the same board (named in the entry).
          if (entry && 'via' in entry && entry.via === 'tensionKept') for (const fct of readBoardAll('tensionKept', { fen: b.fen, lines: READS[b.fen] ?? [], student })) texts.push(fct.text);
        }
        const hit = entry && 'match' in entry ? texts.find((t) => entry.match.test(t))
          : entry && 'all' in entry && entry.all.every((re) => texts.some((t) => re.test(t))) ? entry.all.map((re) => texts.find((t) => re.test(t))).join(' / ') : undefined;
        if (hit) { covered += 1; rows.push(`OK   ${video}:${i} ${x.idea}\n     board ${x.fen}\n     said: ${hit}`); }
        else rows.push(`MISS ${video}:${i} ${x.idea}\n     board ${x.fen}\n     why: ${entry && 'miss' in entry && entry.miss ? entry.miss : 'no computer says it'}`);
        if (!hit && process.env.PLAN_GOLD_DUMP) rows.push(texts.map((t) => `       > ${t}`).join("\n"));
      });
    }
    const counted = onBoard - excluded;
    console.log(`${rows.join('\n')}\n\nplan ideas on a board: ${onBoard}; excluded ${excluded}; covered ${covered}/${counted} = ${Math.round((100 * covered) / Math.max(1, counted))}%`);
    expect(onBoard).toBeGreaterThan(0);
  }, 300_000);
});
