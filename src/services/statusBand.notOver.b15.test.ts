// Mirror build 15, 6si_sctYAS0 #68: winning, but not over — the queenside
// pieces have not started, so the win still takes technique.
import { describe, it, expect } from 'vitest';
import { winningNotOver } from './statusBand';

describe('winningNotOver', () => {
  it('after …Kf7: the knight, bishop, queen and rook are still home', () => {
    expect(winningNotOver('r4b1r/p4kpp/1qn1pn2/8/2pP4/5N2/2P2PPP/RNBQR1K1 w - - 2 15', 'w'))
      .toBe('It is not over yet: your knight on b1, bishop on c1, queen on d1 and rook on a1 have not left their starting squares, so the win still takes technique.');
  });
  it('control: every piece developed — nothing to say', () => {
    expect(winningNotOver('r4b1r/p4kpp/1qn1pn2/8/2pP4/2NQBN2/2P2PPP/R3R1K1 w - - 2 15', 'w')).toBeNull();
  });
});
