// Mirror build 15, 6si_sctYAS0 #42: development before going after c4 is
// said with its reason — the king still home and d4 without a pawn guard.
import { describe, it, expect } from 'vitest';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';
import type { EngineLine } from './engineLineRead';

// The game board before O-O (White to move), the engine's depth-12 read.
const FEN = 'r3kbnr/p4ppp/1qn1p3/4P3/2pP4/5N2/2P2PPP/RNBQK2R w KQkq - 0 12';
const L = (moves: string[], cp: number): EngineLine => ({ moves, cp, mate: null });
const LINES = [
  L(['c2c3', 'g8e7', 'f3d2', 'e7d5', 'd2c4', 'b6c7', 'e1g1', 'a8b8', 'd1g4', 'a7a5', 'c4e3', 'c6e7'], 216),
  L(['e1g1', 'g8e7', 'b1d2', 'b6b5', 'd1e2', 'a7a5', 'd2c4', 'e7c8', 'c1d2', 'f8e7', 'f1b1', 'b5d5', 'c2c3', 'e8g8', 'c4e3'], 206),
  L(['b1d2', 'f8b4', 'e1g1', 'b4d2', 'd1d2', 'g8e7', 'c1a3', 'h7h6', 'a3c5', 'b6b7', 'd2e2', 'e8g8', 'e2c4', 'f8d8'], 153),
  L(['h2h3', 'g8e7', 'c2c3', 'e7d5', 'f3d2', 'f8e7', 'd2c4'], 142),
];

describe('develop-next before the target — with its reason', () => {
  it('the king on e1 and d4 without a pawn guard are why development comes first', () => {
    const p = planIdeas({ fen: FEN, prior: null, lines: LINES }).find((x) => x.kind === 'develop-next' && x.side === 'w' && x.then);
    expect(p).toBeDefined();
    const text = renderPlanIdea(p!, 'w', 'k');
    expect(text).toContain('first. While your king is still on e1 and your pawn on d4 has no pawn to guard it, you cannot go after c4 at full strength.');
  });
  it('control: castled and the pawn guarded — the order is said with no reason', () => {
    const text = renderPlanIdea({ kind: 'develop-next', side: 'w', moves: ['Nbd2', 'Ba3'], then: 'c4', whyFirst: { king: null, pawn: null } }, 'w', 'k');
    expect(text).toBe('Finish development before going after their pawn on c4: Nbd2, then Ba3 first.');
  });
});
