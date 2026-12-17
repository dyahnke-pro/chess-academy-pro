// The pawn that holds back two passers (358seoKegqA, 49.Rd4): their rook on g2
// hits your pawn on g4, nothing guards it, and with it gone their g- and
// h-pawns would both be passed. Rd4 guards it.
import { describe, it, expect } from 'vitest';
import { purposeIdeas } from './purposeIdeas';
import { renderPurposeIdea } from './teachingSentence';

const run = (fenBefore: string, san: string) => purposeIdeas({ fenBefore, san, lines: [], before: [], after: [], passAfter: [] });
const FEN = '4k3/1p4p1/7p/p1P1K3/6P1/1P1R4/6r1/8 w - - 8 49';

describe('stopsPassers', () => {
  it('Rd4 guards g4, the pawn that keeps g7 and h6 from being two connected passers', () => {
    const r = run(FEN, 'Rd4').find((x) => x.kind === 'stopsPassers');
    expect(r).toMatchObject({ kind: 'stopsPassers', pawn: 'g4', passers: ['g7', 'h6'] });
    expect(renderPurposeIdea(r!, 'Rd4', true, 'k')).toMatch(/Rd4 (guards your pawn on g4: if it fell|holds your pawn on g4, the one thing stopping).*g7 and h6.*two connected passed pawns\./);
  });
  it('silent for a move that does not guard the pawn (Rd8+)', () => {
    expect(run(FEN, 'Rd8+').some((x) => x.kind === 'stopsPassers')).toBe(false);
  });
  it('silent with the queens on (a queen each added, same guard)', () => {
    expect(run('3qk3/1p4p1/7p/p1P1K3/6P1/1P1R4/6r1/Q7 w - - 8 49', 'Rd4').some((x) => x.kind === 'stopsPassers')).toBe(false);
  });
  it('silent when the pawn frees only one passer (no h6 pawn)', () => {
    expect(run('4k3/1p4p1/8/p1P1K3/6P1/1P1R4/6r1/8 w - - 8 49', 'Rd4').some((x) => x.kind === 'stopsPassers')).toBe(false);
  });
});
