// The pawn storm a side can make with the kings on opposite wings (Danya gold
// plan, 475QvJRimkI 23: "Black's dream: …g5, …h5, …h4").
import { describe, it, expect } from 'vitest';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

describe('storm-plan', () => {
  it('Black storms the king on h1 with …h5, …g5 and …h4', () => {
    const fen = '2k2r2/ppqnn2p/2p2pp1/4b3/2N1P3/2PB1R1Q/PP4P1/5R1K w - - 0 23';
    const p = planIdeas({ fen, prior: null, lines: [] }).find((x) => x.kind === 'storm-plan' && x.side === 'b');
    expect(p).toMatchObject({ kind: 'storm-plan', king: 'h1', pushes: ['h5', 'g5', 'h4'] });
    expect(renderPlanIdea(p!, 'w', 'k')).toMatch(/With the kings on opposite wings, their attacking plan is a pawn storm at your king on h1: …h5, …g5 and …h4/);
  });
  it('no storm with both kings on the same wing', () => {
    expect(planIdeas({ fen: 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQ1RK1 w - - 6 6', prior: null, lines: [] }).some((x) => x.kind === 'storm-plan')).toBe(false);
  });
});
