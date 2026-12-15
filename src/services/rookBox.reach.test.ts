// "Their rook on f8 holds the f-file" was said with that rook shut off behind
// its own pawns on f7 and f4, the squares beside the king filled by the king's
// own pieces (-FRuDd_oXz4, plies 39-44). A piece that reaches none of the
// squares beside the king holds nothing.
import { describe, it, expect } from 'vitest';
import { rookBoxes } from './rookBox';

describe('rookBox: the cutter must reach the squares beside the king', () => {
  it('a rook behind its own pawns is no cutter', () => {
    const SHUT = 'r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 b - - 1 20';
    expect(rookBoxes(SHUT, 'w').filter((b) => b.owner === 'w')).toEqual([]);
  });
  it('a rook on f5 behind the pawn on f4 is no cutter either', () => {
    const F5 = 'r5k1/p1p3pp/3p4/2pP1r1P/2P2p1q/5Q2/P1P2PK1/R4RN1 w - - 0 23';
    expect(rookBoxes(F5, 'w').filter((b) => b.owner === 'w')).toEqual([]);
  });
  it('control: a queen and a rook that do cut both files still box the king', () => {
    const BOX = '5k2/p1p2r2/3p2Rp/2pP3r/2P1Qppq/7N/P1P2P2/5K1R w - - 2 30';
    const b = rookBoxes(BOX, 'w').find((x) => x.owner === 'b');
    expect(b?.text).toContain('Their king cannot leave the f-file: your queen on e4 holds the e-file and your rook on g6 holds the g-file');
  });
});
