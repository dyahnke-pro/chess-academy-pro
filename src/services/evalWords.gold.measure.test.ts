// THE GOLD GRADE for eval words (evaluation + decision-weight + endgame
// technique): every one of his ideas of these kinds on a real board, with the
// line our computers produce for it, or MISS / EXCLUDED and why. Reads are
// saved Stockfish reads (depth 16, MultiPV 5), never re-run here.
// Run: DANYA_EVALWORDS=1 npx vitest run src/services/evalWords.gold.measure.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { Chess } from 'chess.js';
import { readBoardAll } from './boardComputers';
import { standingOf, decisionWeightOf } from './evalWords';
import { renderStandingWords, renderDecisionWeight } from './teachingSentence';
import type { AnalysisLine } from '../types';

const RUN = process.env.DANYA_EVALWORDS === '1';
const KINDS = new Set(['evaluation', 'decision-weight', 'endgame-technique']);

interface Spec { v: string; k: number; exclude?: string; move?: string; board?: string; expect?: string }
interface Fx { fenBefore?: string; fen?: string; san?: string; before: AnalysisLine[]; after?: AnalysisLine[]; moverPriorCostsCp?: number[] }

const lines = (ls: AnalysisLine[]): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }));

describe.skipIf(!RUN)('eval words against the transcript gold', () => {
  it('prints every idea with its line and the totals', () => {
    const spec = JSON.parse(readFileSync('scripts/danya-gold/evalwords-spec.json', 'utf8')) as { seats: Record<string, 'w' | 'b'>; ideas: Spec[] };
    const fx = JSON.parse(readFileSync('src/services/__fixtures__/danyaEvalWords.reads.json', 'utf8')) as Record<string, Fx>;
    const dir = 'data/danya-gold-transcript';
    expect(existsSync(dir)).toBe(true);
    let total = 0; let produced = 0; let excluded = 0; let existing = 0;
    const misses: string[] = [];
    const byKind: Record<string, { on: number; got: number; ex: number }> = {};
    for (const file of readdirSync(dir).sort()) {
      const g = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')) as { video: string; ideas: Array<{ fen: string | null; kind: string; idea: string; computedBy: string[] }> };
      const seat = spec.seats[g.video];
      g.ideas.forEach((idea, k) => {
        if (!KINDS.has(idea.kind) || !idea.fen) return;
        total += 1;
        const row = (byKind[idea.kind] ??= { on: 0, got: 0, ex: 0 });
        row.on += 1;
        const s = spec.ideas.find((x) => x.v === g.video && x.k === k);
        const head = `${g.video.slice(0, 4)}#${k} [${idea.kind}] ${idea.idea}`;
        if (!s) {
          if (idea.computedBy.length > 0) { existing += 1; produced += 1; row.got += 1; console.log(`OK(existing ${idea.computedBy.join(',')}) ${head}`); return; }
          misses.push(`${head} — no spec`); console.log(`MISS ${head} — no spec`); return;
        }
        if (s.exclude) { excluded += 1; row.ex += 1; console.log(`EXCLUDED ${head} — ${s.exclude}`); return; }
        let texts: string[] = [];
        if (s.move) {
          const f = fx[s.move];
          const mover = new Chess(f.fenBefore as string).turn();
          texts = readBoardAll('evalWords', {
            words: { fenBefore: f.fenBefore as string, san: f.san as string, moverIsStudent: mover === seat, tense: 'past', namesPlayedMove: true },
            student: seat, before: lines(f.before), after: lines(f.after ?? []), priorCostsCp: f.moverPriorCostsCp ?? null,
          }).map((x) => x.text);
        } else if (s.board) {
          const f = fx[s.board];
          const st = standingOf(s.board, f.before);
          if (st) texts.push(renderStandingWords({ band: st.band, favoursStudent: st.favours === null ? null : st.favours === seat, materialEdge: st.materialEdge, endgame: st.endgame, mate: st.mate }, s.board));
          const dw = decisionWeightOf(s.board, f.before, null);
          if (dw) texts.push(renderDecisionWeight({ moves: dw.moves, played: null, mine: dw.mover === seat, mover: dw.mover }, s.board));
        }
        const hit = texts.find((t) => new RegExp(s.expect as string, 'i').test(t));
        if (hit || idea.computedBy.length > 0) {
          produced += 1; row.got += 1;
          console.log(`OK ${head}\n     → ${hit ?? `(existing ${idea.computedBy.join(',')})`}`);
        } else {
          misses.push(head);
          console.log(`MISS ${head}\n     said: ${texts.join(' | ') || '(nothing)'}`);
        }
      });
    }
    const counted = total - excluded;
    console.log(`\nTOTAL on boards ${total}; excluded ${excluded}; produced ${produced}/${counted} (${Math.round((100 * produced) / counted)}%), of which already carried by an existing computer ${existing}`);
    for (const [kind, r] of Object.entries(byKind)) console.log(`  ${kind}: ${r.got}/${r.on - r.ex} (excluded ${r.ex})`);
    expect(counted).toBeGreaterThan(0);
  });
});
