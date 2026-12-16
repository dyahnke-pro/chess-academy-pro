// Mirror build 15, 6si_sctYAS0 #66: after …Kf7 their pawn on e6 is held by
// the king alone — the king is a poor guard while the queens are on.
import { describe, it, expect } from 'vitest';
import { royalDefenderTarget } from './reviewTeachingPoints';

// The game board after …Kf7: your rook on e1 hits e6, only the king guards it.
const FEN = 'r4b1r/p4kpp/1qn1pn2/8/2pP4/5N2/2P2PPP/RNBQR1K1 w - - 2 15';

describe('royalDefenderTarget — a pawn held only by the king', () => {
  it('…Kf7: e6 is guarded only by the king', () => {
    expect(royalDefenderTarget(FEN, 'w')).toBe('their pawn on e6 is guarded only by the king — and the king and queen are the worst defenders, because the moment you hit the guard the pawn drops');
  });
  it('control: an ending with no queens — a king guarding its pawn is its job', () => {
    expect(royalDefenderTarget('r4b1r/p4kpp/2n1pn2/8/2pP4/5N2/2P2PPP/RNB1R1K1 w - - 2 15', 'w')).toBeNull();
  });
  it('control: a pawn hit only by a pawn is a lever, not said', () => {
    expect(royalDefenderTarget('4k3/8/3p4/4P3/8/8/8/Q3K2q w - - 0 30', 'w')).toBeNull();
  });
});
