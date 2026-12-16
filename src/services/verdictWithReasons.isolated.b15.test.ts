// Mirror build 15, 6si_sctYAS0 #152: the standing (about +3) carries its
// structural reason — three isolated pawns of theirs against none of yours.
import { describe, it, expect } from 'vitest';
import { verdictWithReasons, reasonClauses } from './verdictWithReasons';

// The line board after …Nd8 c3 …Be7 (White to move, d18 about +3).
const FEN = 'r2nk2r/p3b1pp/1q2pn2/8/2pP4/2P2N2/5PPP/RNBQR1K1 w kq - 1 16';

describe('verdictWithReasons — the worse pawns', () => {
  it('their a7, c4 and e6 are isolated and none of yours are', () => {
    const v = verdictWithReasons({ fen: FEN, evalCp: 300, mate: null, lines: null, student: 'w', lastMove: null, said: new Set() });
    expect(reasonClauses(v!)).toContain('their pawns on a7, c4 and e6 are isolated and none of yours are');
  });
  it('control: your own pawn on c3 isolated too (no d-pawn) — not a plus to name', () => {
    const fen = 'r2nk2r/p3b1pp/1q2pn2/8/2p5/2P2N2/5PPP/RNBQR1K1 w kq - 1 16';
    const v = verdictWithReasons({ fen, evalCp: 300, mate: null, lines: null, student: 'w', lastMove: null, said: new Set() });
    expect(v ? reasonClauses(v).some((c) => /isolated and none/.test(c)) : false).toBe(false);
  });
});
