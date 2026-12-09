import { describe, it, expect } from 'vitest';
import { linkFacts, FACT_LINKS, type FactLink } from './factLinks';
import type { ThoughtFact } from './thoughtComposer';

const fact = (computer: string, claims: string[], squares: string[], text: string): ThoughtFact =>
  ({ computer, claims, squares, text, weight: 50 } as unknown as ThoughtFact);

const LINK: FactLink = { id: 't', lead: 'try:wins', support: 'eval:verdict', anchor: 'square', ideas: ['X#1'], why: 'test' };

describe('linked facts (factLinks)', () => {
  it('joins two halves made by different computers when they share a square', () => {
    const a = fact('tryLines', ['try:wins:f4'], ['g5', 'f4'], 'If …g5, the bishop on f4 falls.');
    const b = fact('evalWords', ['eval:verdict:clear'], ['f4'], 'White is clearly better');
    const out = linkFacts([a, b], [LINK]);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe('If …g5, the bishop on f4 falls. White is clearly better');
    expect(out[0].claims).toContain('link:t');
    expect(out[0].computer).toBe('tryLines');
  });
  it('leaves them apart with no shared anchor', () => {
    const a = fact('tryLines', ['try:wins:f4'], ['f4'], 'A.');
    const b = fact('evalWords', ['eval:verdict:clear'], ['a1'], 'B.');
    expect(linkFacts([a, b], [LINK])).toHaveLength(2);
  });
  it('a half alone stands alone', () => {
    const a = fact('tryLines', ['try:wins:f4'], ['f4'], 'A.');
    expect(linkFacts([a], [LINK])).toEqual([a]);
  });
  it('never joins two facts of the same computer (one computer, one job)', () => {
    const a = fact('tryLines', ['try:wins:f4'], ['f4'], 'A.');
    const b = fact('tryLines', ['eval:verdict:clear'], ['f4'], 'B.');
    expect(linkFacts([a, b], [LINK])).toHaveLength(2);
  });
  it('a fact is in at most one link (no chains)', () => {
    const a = fact('tryLines', ['try:wins:f4'], ['f4'], 'A.');
    const b = fact('evalWords', ['eval:verdict:clear'], ['f4'], 'B.');
    const c = fact('moveAspects', ['eval:verdict:other'], ['f4'], 'C.');
    const second: FactLink = { ...LINK, id: 'u', lead: 'eval:verdict', support: 'eval:verdict' };
    const out = linkFacts([a, b, c], [LINK, second]);
    expect(out.filter((f) => f.claims.some((x) => x.startsWith('link:')))).toHaveLength(1);
  });
  it('every link row names its gold ideas and why', () => {
    for (const l of FACT_LINKS) { expect(l.ideas.length).toBeGreaterThan(0); expect(l.why.trim()).not.toBe(''); }
  });
});
