// Mirror build 15, 6si_sctYAS0 #79: the knight on g5 is the rook on e6's
// only guard against their king on d7.
import { describe, it, expect } from 'vitest';
import { kingHeldOff } from './boardTeachConcepts';
import { renderKingHeldOff } from './teachingSentence';

const FEN = '2r2b1r/p2k2pp/1qP1Rn2/6N1/2p5/8/2P2PPP/RNBQ2K1 b - - 0 18';

describe('kingHeldOff', () => {
  it('the rook on e6: hit by the king on d7, guarded by the knight on g5 alone', () => {
    const k = kingHeldOff(FEN, 'w');
    expect(k).toEqual({ unit: { square: 'e6', piece: 'rook' }, guard: { square: 'g5', piece: 'knight' }, king: 'd7' });
    expect(renderKingHeldOff({ mine: true, unit: k!.unit.piece, unitSq: k!.unit.square, guard: k!.guard.piece, guardSq: k!.guard.square, king: k!.king }))
      .toBe('Your knight on g5 is the only guard of your rook on e6, which their king on d7 hits: the knight has to stay, or the king takes the rook.');
  });
  it('control: a second guard (a queen on e2) — no lone guard to name', () => {
    expect(kingHeldOff('2r2b1r/p2k2pp/1qP1Rn2/6N1/2p5/8/2P1QPPP/RNB3K1 b - - 0 18', 'w')).toBeNull();
  });
});
