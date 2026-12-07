import { describe, it, expect } from 'vitest';
import { squaresChanged } from './learnTurnDoor';

describe('squaresChanged', () => {
  it('names the two squares of a move', () => {
    const before = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const after = 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect([...squaresChanged(before, after)].sort()).toEqual(['c5', 'c7']);
  });
  it('names four squares for castling', () => {
    const before = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
    const after = 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1';
    expect([...squaresChanged(before, after)].sort()).toEqual(['e1', 'f1', 'g1', 'h1']);
  });
});
