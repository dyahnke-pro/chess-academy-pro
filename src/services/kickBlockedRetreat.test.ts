import { describe, expect, it } from 'vitest';
import { computeMoveFundamentals } from './moveFundamentals';

// A kicked knight whose only central retreat is held by its own piece.
describe('a kick names a retreat square blocked by their own piece', () => {
  it('…b6 against Nc5 with their queen on d3: d3 is taken by their own queen', () => {
    const fen = 'r1b3k1/ppp1p1b1/2nq2pp/2Np4/3P1r2/2PQ1N1P/PP3PP1/2KR3R b - - 3 13';
    const tempo = computeMoveFundamentals(fen, 'b6', 'black').find((f) => f.id === 'tempo');
    expect(tempo?.led).toBe('kicks their knight off c5, gaining time, and its retreat to d3 is blocked by their own queen');
  });
  it('CONTROL: …b6 against Nc5 with d3 empty says only the kick', () => {
    const fen = 'r1b3k1/ppp1p1b1/2nq2pp/2Np4/3P1r2/2P2N1P/PP1Q1PP1/2KR3R b - - 3 13';
    const tempo = computeMoveFundamentals(fen, 'b6', 'black').find((f) => f.id === 'tempo');
    expect(tempo?.led).toBe('kicks their knight off c5, gaining time');
  });
});
