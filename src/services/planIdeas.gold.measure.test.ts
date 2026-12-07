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
import { playLine } from './engineLineRead';
import { PLAN_GOLD } from '../../scripts/danya-gold/plan-gold';
import reads from './planIdeas.reads.json';
import priors from './planIdeas.priors.json';
import nexts from './planIdeas.nexts.json';

type Line = { moves: string[]; cp: number | null; mate: number | null };
const READS = reads as Record<string, Line[]>;
const PRIORS = priors as Record<string, { fenBefore: string; san: string }>;
/** The board after the game move played on a gold board (the lesson for that move reads it). */
const NEXTS = nexts as Record<string, { fenAfter: string; san: string }>;
const DIR = 'data/danya-gold-transcript';

describe.runIf(process.env.PLAN_GOLD === '1')('plan ideas against the transcript gold', () => {
  it('prints every plan idea and the totals', () => {
    let onBoard = 0; let covered = 0; let excluded = 0;
    const reg: Record<string, { n: number; ok: number }> = {};
    const count = (r: string | undefined, ok: boolean): void => { const k = r ?? 'none'; reg[k] = reg[k] ?? { n: 0, ok: 0 }; reg[k].n += 1; if (ok) reg[k].ok += 1; };
    const rows: string[] = [];
    for (const f of readdirSync(DIR).sort()) {
      const video = f.replace(/\.json$/, '');
      const gold = JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as { ideas: Array<{ fen: string | null; san: string | null; idea: string; kind: string; computedBy: string[] }> };
      gold.ideas.forEach((x: { fen: string | null; san: string | null; idea: string; kind: string; computedBy: string[]; register?: string }, i) => {
        if ((x.kind !== 'plan' && x.kind !== 'plan-change') || !x.fen) return;
        onBoard += 1;
        const entry = PLAN_GOLD[`${video}:${i}`];
        if (entry && 'exclude' in entry) { excluded += 1; rows.push(`EXCL ${video}:${i} ${x.idea}\n     board ${x.fen}\n     reason: ${entry.exclude}`); return; }
        if (x.computedBy.length) { covered += 1; count(x.register, true); rows.push(`HAD  ${video}:${i} ${x.idea}\n     already: ${x.computedBy.join(', ')}`); return; }
        // A recap or a multi-board idea: each part graded on its own game
        // board (rebuilt from the video bank), the move played there read as
        // the prior by planIdeas and by purposeIdeas (what the move is for).
        if (entry && 'parts' in entry) {
          const hits = entry.parts.map((pt) => {
            const c = new Chess(pt.board); const m = c.move(pt.san); const after = c.fen();
            const texts2: string[] = [];
            for (const student of ['w', 'b'] as const) {
              for (const fct of readBoardAll('planIdeas', { fen: after, prior: { fenBefore: pt.board, san: m.san }, lines: READS[after] ?? [], priorLines: READS[pt.board] ?? [], student })) texts2.push(fct.text);
              for (const fct of readBoardAll('planIdeas', { fen: pt.board, prior: null, lines: READS[pt.board] ?? [], priorLines: [], student })) texts2.push(fct.text);
              const conv = (ls: Line[] | undefined) => (ls ?? []).map((l) => ({ moves: l.moves, evaluation: l.cp ?? 0, mate: l.mate }));
              const sanLines = (READS[after] ?? []).map((l) => playLine(after, l.moves).moves.map((x) => x.san));
              for (const fct of readBoardAll('purposeIdeas', { words: { fenBefore: pt.board, san: m.san, moverIsStudent: m.color === student, tense: 'past', namesPlayedMove: true }, student, lines: sanLines, reads: { before: conv(READS[pt.board]), passBefore: [], after: conv(READS[after]), passAfter: [] } } as never)) texts2.push(fct.text);
            }
            const h = texts2.find((t) => pt.match.test(t.replace(/…/g, '')));
            if (!h && process.env.PLAN_GOLD_DUMP) rows.push(`  part ${pt.san}:\n${texts2.map((t) => `       > ${t}`).join('\n')}`);
            return h;
          });
          const ok = hits.every((h) => !!h);
          count(x.register, ok);
          if (ok) { covered += 1; rows.push(`OK   ${video}:${i} ${x.idea}\n     parts: ${hits.join(' / ')}`); }
          else rows.push(`MISS ${video}:${i} ${x.idea}\n     why: part(s) ${entry.parts.map((pt, k) => (hits[k] ? null : pt.san)).filter(Boolean).join(', ')} not said${'miss' in entry && entry.miss ? ` — ${entry.miss}` : ''}`);
          return;
        }
        // A gold board that is not the one the idea is about is replaced by the
        // video bank's board for that moment (the entry's `board`).
        const fen = entry && 'board' in entry && entry.board ? entry.board : x.fen;
        const boards: Array<{ fen: string; prior: { fenBefore: string; san: string } | null }> = [{ fen, prior: PRIORS[fen] ?? null }];
        try { const c = new Chess(fen); if (x.san) { c.move(x.san); boards.push({ fen: c.fen(), prior: { fenBefore: fen, san: x.san } }); } } catch { /* a move of another board */ }
        // A try (his alternative, or a line he names): the board after its
        // moves, read with the try's last move as the prior.
        if (entry && 'try' in entry && entry.try) {
          try {
            const c = new Chess(fen); let before = fen; let last = '';
            for (const mv of entry.try.split(' ')) { before = c.fen(); last = c.move(mv).san; }
            boards.push({ fen: c.fen(), prior: { fenBefore: before, san: last } });
          } catch { /* an illegal try is a table error, seen as a miss */ }
        }
        const nx = NEXTS[fen];
        if (nx && !boards.some((b) => b.fen === nx.fenAfter)) boards.push({ fen: nx.fenAfter, prior: { fenBefore: fen, san: nx.san } });
        const texts: string[] = [];
        for (const b of boards) for (const student of ['w', 'b'] as const) {
          for (const fct of readBoardAll('planIdeas', { fen: b.fen, prior: b.prior, lines: READS[b.fen] ?? [], priorLines: b.prior ? READS[b.prior.fenBefore] ?? [] : [], student })) texts.push(fct.text);
          // An idea another computer already carries on the same board (named in the entry).
          if (entry && 'via' in entry && entry.via) for (const fct of readBoardAll(entry.via as never, { fen: b.fen, prior: b.prior, lines: READS[b.fen] ?? [], priorLines: b.prior ? READS[b.prior.fenBefore] ?? [] : [], student } as never)) texts.push(fct.text);
        }
        // The gold's regexes name moves without the Black-move mark ("…"): the
        // mark is how a move is said, not part of the claim.
        const bare = (t: string): string => t.replace(/…/g, '');
        const hit = entry && 'match' in entry ? texts.find((t) => entry.match.test(bare(t)))
          : entry && 'all' in entry && entry.all.every((re) => texts.some((t) => re.test(bare(t)))) ? entry.all.map((re) => texts.find((t) => re.test(bare(t)))).join(' / ') : undefined;
        count(x.register, !!hit);
        if (hit) { covered += 1; rows.push(`OK   ${video}:${i} ${x.idea}\n     board ${x.fen}\n     said: ${hit}`); }
        else rows.push(`MISS ${video}:${i} ${x.idea}\n     board ${x.fen}\n     why: ${entry && 'miss' in entry && entry.miss ? entry.miss : 'no computer says it'}`);
        if (!hit && process.env.PLAN_GOLD_DUMP) rows.push(texts.map((t) => `       > ${t}`).join("\n"));
      });
    }
    const counted = onBoard - excluded;
    console.log(`${Object.entries(reg).map(([k, v]) => `${k}: ${v.ok}/${v.n}`).join('; ')}\n${rows.join('\n')}\n\nplan ideas on a board: ${onBoard}; excluded ${excluded}; covered ${covered}/${counted} = ${Math.round((100 * covered) / Math.max(1, counted))}%`);
    expect(onBoard).toBeGreaterThan(0);
  }, 300_000);
});
