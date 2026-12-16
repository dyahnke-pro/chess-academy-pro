// Builder 23 (video 1671V8LrEwk ply 44, mirror #62): …Rfe8, not …Rae8 — the
// rook on f8 would be shut in, the a8 rook keeps its squares.
import { describe, it, expect } from 'vitest';
import { computeMoveFundamentals } from './moveFundamentals';

describe('which rook', () => {
  it('…Rfe8 keeps the a8 rook free; …Rae8 would shut the f8 rook in', () => {
    const fs = computeMoveFundamentals('r4rk1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 b - - 0 22', 'Rfe8', 'black');
    expect(fs.find((f) => f.id === 'right-rook')?.led).toBe('sends the rook from f8: after …Rae8 that rook would have no move at all, while the rook on a8 still has b8, c8 and d8');
  });
  it('control: …Rae8 (the rook it leaves behind has no move) says nothing', () => {
    const fs = computeMoveFundamentals('r4rk1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 b - - 0 22', 'Rae8', 'black');
    expect(fs.some((f) => f.id === 'right-rook')).toBe(false);
  });
});

describe('a pawn behind the hit (mirror #50)', () => {
  it('…Na5 hits the queen from a square the b6 pawn guards', () => {
    const fs = computeMoveFundamentals('r4rk1/p1p2ppp/1pn1bq2/3p4/8/PQP2N2/5PPP/1R2RBK1 b - - 1 17', 'Na5', 'black');
    expect(fs.find((f) => f.id === 'guarded-landing')?.led).toBe('lands on a5, where your pawn on b6 guards it: when their queen steps to a4, b4 or b5 it hits your knight but cannot take it');
  });
});
