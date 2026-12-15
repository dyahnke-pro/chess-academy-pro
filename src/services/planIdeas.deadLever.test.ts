// The lever that only loses a pawn (mirror -FRuDd_oXz4 #58, corrected): on the
// board after 13.g3 …c6 is no break: dxc6 takes it and nothing takes back.
import { describe, it, expect } from 'vitest';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const levers = (fen: string, student: 'w' | 'b'): string[] =>
  planIdeas({ fen, prior: null, lines: [] }).filter((p) => p.kind === 'chain-lever').map((p) => renderPlanIdea(p, student, 'k'));

describe('a lever that only loses its pawn', () => {
  it('the game board after 13.g3: …c6 is met by dxc6', () => {
    const t = levers('r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 13', 'w').join(' ');
    expect(t).toMatch(/…c6 is no break yet: dxc6 just takes the pawn, and nothing of theirs can take back\.$/);
    expect(t).toMatch(/…f5 hits your pawn on e4\./);
  });
  it('with a pawn on b7 behind it, …c6 is a real lever and is said as one', () => {
    const t = levers('r1b2rk1/ppp1qppp/3p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 13', 'w').join(' ');
    expect(t).toMatch(/…c6 hits your pawn on d5\./);
    expect(t).not.toMatch(/no break/);
  });
});
