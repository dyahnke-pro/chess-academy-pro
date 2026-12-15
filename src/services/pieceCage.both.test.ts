// g3 against two knights (mirror -FRuDd_oXz4 #40, #49): the knight that came
// to h5 was heading for f4; g3 takes that square, and only f6 is left for it.
import { describe, it, expect } from 'vitest';
import { pieceCage } from './pieceCage';

const FEN = 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBN1P/P1P2PPK/R2Q1R2 w - - 4 13';

describe('pieceCage: every piece the move cages', () => {
  it('g3 cages both knights, and the one on h5 can only go back to f6', () => {
    const c = pieceCage(FEN, 'g3', true);
    expect(c).not.toBeNull();
    expect(c!.clause).toContain('from their knight on g6');
    expect(c!.clause).toContain('and f4 from their knight on h5, which has only f6 left');
    expect(c!.squares).toEqual(expect.arrayContaining(['g6', 'h5', 'f4', 'f6']));
  });
  it('control: with the h5 knight back on f6 only the g6 knight is caged', () => {
    const ONE = 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PPK/R2Q1R2 w - - 4 13';
    const c = pieceCage(ONE, 'g3', true);
    expect(c?.clause ?? '').not.toContain('h5');
    expect(c?.clause ?? '').not.toContain(', and ');
  });
});
