// The move joins the attack on the king in an ending (Danya v4 26ZXZEiudhA game 0,
// Ng5 with the queens off: four of his pieces are at the king).
import { describe, it, expect } from 'vitest';
import { readBoardAll } from './boardComputers';

const FEN = 'r2r2k1/2p1R1pp/pp6/4Np1b/P2P1P2/1PnB1N1P/2P2P2/R5K1 w - - 1 27';
const replies = [{ cp: 606, mate: null, moves: ['h5g6', 'd3c4'] }];

describe('the king stays the target in an ending', () => {
  it('Ng5 brings the knight to their king, with the queens off', () => {
    const facts = readBoardAll('kingSiege', { fenBefore: FEN, san: 'Ng5', student: 'w', replies } as never);
    const t = facts.map((f) => f.text).find((x) => /even in an ending/.test(x));
    expect(t).toMatch(/^Ng5 brings your knight to their king too\. The queens are off, but (four|five) of your pieces are at their king or a move from it, against two at yours: the king is still the target, even in an ending\./);
  });
  it('a move away from the king says nothing of the kind (control)', () => {
    const facts = readBoardAll('kingSiege', { fenBefore: FEN, san: 'a5', student: 'w', replies } as never);
    expect(facts.some((f) => /even in an ending/.test(f.text))).toBe(false);
  });
});
