// THE GOLD GRADE for the tactic kinds (tactic-found / tactic-missed): every
// one of his tactic ideas on a real board, with the line our computers produce
// for it (through the registry), or MISS / EXCLUDED and why. Reads are saved
// Stockfish reads (depth 18, MultiPV 4; a named try read alone), never re-run.
// Run: DANYA_TACTICS=1 npx vitest run src/services/lineTactics.gold.measure.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { readBoardAll } from './boardComputers';
import type { EngineLine } from './engineLineRead';

const RUN = process.env.DANYA_TACTICS === '1';
const KINDS = new Set(['tactic-found', 'tactic-missed']);

interface Spec { v: string; k: number; exclude?: string; expect?: string; queenNet?: [string, string] }
interface Fx { fen: string; prior: { fenBefore: string; san: string } | null; priorLines: EngineLine[] | null; lines: EngineLine[]; tries: EngineLine[] | null }

describe.skipIf(!RUN)('line tactics against the transcript gold', () => {
  it('prints every idea with its line and the totals', () => {
    const spec = JSON.parse(readFileSync('scripts/danya-gold/tactics-spec.json', 'utf8')) as { seats: Record<string, 'w' | 'b'>; ideas: Spec[] };
    const fx = JSON.parse(readFileSync('src/services/__fixtures__/danyaTactics.reads.json', 'utf8')) as Record<string, Fx>;
    const dir = 'data/danya-gold-transcript';
    expect(existsSync(dir)).toBe(true);
    let total = 0; let produced = 0; let excluded = 0; let existing = 0;
    const byKind: Record<string, { on: number; got: number; ex: number }> = {};
    for (const file of readdirSync(dir).sort()) {
      const g = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')) as { video: string; ideas: Array<{ fen: string | null; kind: string; idea: string; computedBy: string[] }> };
      const student = spec.seats[g.video];
      g.ideas.forEach((idea, k) => {
        if (!KINDS.has(idea.kind) || !idea.fen) return;
        total += 1;
        const row = (byKind[idea.kind] ??= { on: 0, got: 0, ex: 0 });
        row.on += 1;
        const head = `${g.video.slice(0, 4)}#${k} [${idea.kind}] ${idea.idea}`;
        const s = spec.ideas.find((x) => x.v === g.video && x.k === k);
        if (!s) {
          if (idea.computedBy.length > 0) { existing += 1; produced += 1; row.got += 1; console.log(`OK(existing ${idea.computedBy.join(',')}) ${head}`); return; }
          console.log(`MISS ${head} — no spec`); return;
        }
        if (s.exclude) { excluded += 1; row.ex += 1; console.log(`EXCLUDED ${head} — ${s.exclude}`); return; }
        let texts: string[];
        if (s.queenNet) {
          texts = readBoardAll('queenNet', { fenBefore: s.queenNet[0], san: s.queenNet[1], student }).map((f) => f.text);
        } else {
          const f = fx[`${g.video}#${k}`];
          texts = readBoardAll('lineTactics', { fen: f.fen, prior: f.prior, priorLines: f.priorLines, lines: f.lines, tries: f.tries, student }).map((x) => x.text);
        }
        const hit = texts.find((t) => new RegExp(s.expect as string).test(t));
        if (hit) { produced += 1; row.got += 1; console.log(`OK ${head}\n     → ${hit}`); }
        else console.log(`MISS ${head}\n     said: ${texts.join(' | ') || '(nothing)'}`);
      });
    }
    const counted = total - excluded;
    console.log(`\nTOTAL on boards ${total}; excluded ${excluded}; produced ${produced}/${counted} (${Math.round((100 * produced) / counted)}%), of which already carried by an existing computer ${existing}`);
    for (const [kind, r] of Object.entries(byKind)) console.log(`  ${kind}: ${r.got}/${r.on - r.ex} (excluded ${r.ex})`);
    expect(produced / counted).toBeGreaterThanOrEqual(0.9);
  });
});
