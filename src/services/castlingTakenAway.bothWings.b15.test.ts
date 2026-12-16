// Mirror build 15, 6si_sctYAS0 #136: the queen on c4 sees c8 and g8, so
// castling is off both ways — not only the wing the move newly covered.
import { describe, it, expect } from 'vitest';
import { castlingTakenAway } from './castlingTakenAway';

// The line board before Qxc4 (…Qxe6+ Be7 Re1 …Qd7 played).
const FEN = 'r3k2r/p2qb1pp/4Qn2/8/2p5/8/2P2PPP/RNB1R1K1 w kq - 2 18';

describe('castlingTakenAway — one piece covering both wings', () => {
  it('Qxc4: the queen sees c8 and g8, no castling either way', () => {
    const r = castlingTakenAway(FEN, 'Qxc4', 'w');
    expect(r?.text).toBe("Your queen now sees c8 and g8, so they can't castle on either side while it stays there.");
    expect(r?.squares).toEqual(['c4', 'c8', 'g8']);
  });
  it('control: a pawn on f7 blocks the diagonal — Qxc4 covers only c8, one wing said', () => {
    const r = castlingTakenAway('r3k2r/p2qbppp/4Qn2/8/2p5/8/2P2PPP/RNB1R1K1 w kq - 2 18', 'Qxc4', 'w');
    expect(r?.text).toBeDefined();
    expect(r!.text).toContain('long');
    expect(r!.text).not.toContain('either side');
  });
});
