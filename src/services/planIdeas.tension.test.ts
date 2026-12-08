// tension-gone (Danya gold plan, 6si_sctYAS0 6.Be2, after 5…c4: "provoking
// …c4 was the point of Bd3").
import { describe, it, expect } from 'vitest';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

describe('tension-gone', () => {
  it('after …c4 Be2: the c4 pawn drove the bishop back and no longer presses on d4', () => {
    const fen = 'r1bqkbnr/pp3ppp/2n1p3/3pP3/2pP4/5N2/PPP1BPPP/RNBQK2R b KQkq - 1 6';
    const prior = { fenBefore: 'r1bqkbnr/pp3ppp/2n1p3/3pP3/2pP4/3B1N2/PPP2PPP/RNBQK2R w KQkq - 0 6', san: 'Be2' };
    const p = planIdeas({ fen, prior, lines: [] }).find((x) => x.kind === 'tension-gone');
    expect(p).toMatchObject({ pawn: 'c4', kicked: 'd3', released: 'd4' });
    expect(renderPlanIdea(p!, 'w', 'k')).toBe('Their pawn on c4 drove your bishop back from d3, but it no longer presses on your pawn on d4: the tension is gone, and the pawn on c4 is fixed there.');
  });
  it('silent for a retreat from a piece kick (the Ruy bishop after …a6 Ba4 keeps …a6 on nothing)', () => {
    const prior = { fenBefore: 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4', san: 'Ba4' };
    expect(planIdeas({ fen: 'r1bqkbnr/1ppp1ppp/p1n5/4p3/B3P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 1 4', prior, lines: [] }).some((x) => x.kind === 'tension-gone')).toBe(false);
  });
});
