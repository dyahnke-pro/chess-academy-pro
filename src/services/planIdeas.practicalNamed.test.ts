// THE ENGINE'S PREFERENCE IN THE PRACTICAL PLAN IS NAMED ONLY WHEN THE READ
// SINGLES IT OUT (danya v5b-3 F-ply29): g3 here was said with "the engine
// prefers Ne4, about half a pawn better" off a depth-12 weighing read where
// Ne4 and Ne5 sat three centipawns apart; at depth 18 Bd3 is the engine's
// move (-0.35) and Ne4 is not near it.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const FEN = 'r4rk1/pp1bq1p1/2n1p2p/2p4n/2P5/2N2N2/PP2BPPP/R2Q1RK1 w - - 0 15';
const line = (moves: string[], cp: number): { moves: string[]; cp: number; mate: null } => ({ moves, cp, mate: null });
const after = [line(['a8d8', 'd1c2', 'e6e5', 'c3d5', 'e7f7'], -99), line(['h5f6', 'd1d2', 'a8d8'], -81)];
function practical(priorLines: ReturnType<typeof line>[]): string[] {
  const c = new Chess(FEN); c.move('g3');
  return planIdeas({ fen: c.fen(), prior: { fenBefore: FEN, san: 'g3' }, lines: after, priorLines })
    .filter((p) => p.kind === 'practical-move').map((p) => renderPlanIdea(p, 'w', 'k'));
}

describe('practical-move: the preferred move is named only when the read resolves it', () => {
  it('the row board: Ne4 and Ne5 tie at the top — the move is not named', () => {
    const t = practical([line(['c3e4', 'h5f4'], -50), line(['f3e5', 'c6e5'], -53), line(['e2d3', 'a8d8'], -87), line(['g2g3', 'a8d8'], -98)]);
    expect(t.length).toBe(1);
    expect(t[0]).toMatch(/The engine has a move about half a pawn better\.$/);
    expect(t[0]).not.toMatch(/Ne4|Ne5/);
  });

  it('control: a top move clear of the rest is still named', () => {
    const t = practical([line(['c3e4', 'h5f4'], -50), line(['e2d3', 'a8d8'], -97), line(['g2g3', 'a8d8'], -98)]);
    expect(t.length).toBe(1);
    expect(t[0]).toMatch(/The engine prefers Ne4, about half a pawn better\.$/);
  });
});
