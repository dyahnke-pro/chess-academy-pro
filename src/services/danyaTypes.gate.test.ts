// 🔴🔴 THE DECIDER SPEAKS ONLY HIS IDEA TYPES (David 2026-12-08). On real
// boards of his 5 benchmark games (the facts our computers made there,
// `src/test/fixtures/danya-type-boards.json`): nothing off the type list is
// spoken on any surface; in Review every fact of one of his types reaches the
// composer (only a same-claim / already-said hold may still quiet it); a
// lesson speaks only typed facts, at most `learnK` of them. And the runtime
// match agrees with the fitter's (`fit-types.py`) fact for fact.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import boards from '../test/fixtures/danya-type-boards.json';
import table from '../data/danya-types.json';
import { composeThought, NOT_LED, type ThoughtFact } from './thoughtComposer';
import { hisType, typeSelect } from './danyaTypes';
import { realThoughtFacts } from '../test/thoughtFactFixture';

interface RawFact { id: string; computer: string; kind: string; idea: string; seat: string; step: string; source: string; group: string; text: string; typed: boolean }
interface Board { video: string; fen: string; san: string; live: RawFact[]; review: RawFact[] }
const SQ = /[a-h][1-8]/g;

function moveSquares(b: Board): Set<string> {
  const m = new Chess(b.fen).move(b.san);
  return new Set([m.from, m.to]);
}
let base: ThoughtFact | null = null;
function toFacts(raw: readonly RawFact[], fen: string): ThoughtFact[] {
  base ??= realThoughtFacts()[0];
  const b = base;
  return raw.map((r, i) => ({ ...b,
    ...(r as unknown as Partial<ThoughtFact>), text: r.text, id: `${r.id}#${i}`,
    squares: r.text.match(SQ) ?? [], claims: [`${r.id}#${i}`], fen,
  } as ThoughtFact));
}
const fresh = () => ({ keys: new Set<string>() }) as unknown as Parameters<typeof composeThought>[2];

describe('the decider speaks only his idea types', () => {
  const all = boards as unknown as Board[];
  it('is on, and runs on real benchmark boards', () => {
    expect(typeSelect()).toBe('types');
    expect(all.length).toBeGreaterThanOrEqual(10);
    expect(table.types.length).toBeGreaterThan(0);
  });

  it('matches exactly what the fitter matched', () => {
    for (const b of all) for (const reg of ['live', 'review'] as const) {
      const ms = moveSquares(b);
      for (const r of b[reg]) {
        const f = { ...r, id: r.id, squares: r.text.match(SQ) ?? [] };
        expect(hisType(f, ms) !== null, `${b.video} ${b.san} ${r.id}`).toBe(r.typed);
      }
    }
  });

  it('Review hands every typed fact on, and speaks nothing off the list', () => {
    for (const b of all) {
      const ms = moveSquares(b);
      const facts = toFacts(b.review, b.fen);
      const typed = new Set(facts.filter((_, i) => b.review[i].typed).map((f) => f.id));
      const out = composeThought(facts, 'review', fresh(), NOT_LED, null, ms);
      for (const f of out.kept) expect(typed.has(f.id), `${b.san}: ${f.text}`).toBe(true);
      for (const h of out.held) if (typed.has(h.fact.id)) expect(h.why).not.toBe('not-his-idea');
      expect(out.kept.length).toBeGreaterThan(0);
    }
  });

  it('a lesson speaks only typed facts, at most learnK', () => {
    for (const b of all) {
      const ms = moveSquares(b);
      const facts = toFacts(b.live, b.fen);
      const typed = new Set(facts.filter((_, i) => b.live[i].typed).map((f) => f.id));
      const out = composeThought(facts, 'lesson', fresh(), NOT_LED, null, ms);
      for (const f of out.kept) expect(typed.has(f.id.replace(/^two-jobs:/, '')) || typed.has(f.id), `${b.san}: ${f.text}`).toBe(true);
      expect(out.kept.length).toBeLessThanOrEqual(table.learnK);
    }
  });
});
