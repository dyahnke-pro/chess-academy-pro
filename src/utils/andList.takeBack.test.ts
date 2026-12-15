// A take-back on the same square is never left out of a spoken line
// (coordinator bug 2, -FRuDd_oXz4 20…f5: exf5 …Rxf5 Bxf5 …Bxf5).
import { describe, it, expect } from 'vitest';
import { lineShape, lineShapePlies } from './andList';

describe('a take-back between two said moves', () => {
  const fen = 'r1b2rk1/p1p3pp/3p4/2pP1p1P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 w - - 0 21';
  const line = ['exf5', '…Rxf5', 'Bxf5', '…Bxf5'];
  it('the line is said in order, each move with its mover', () => {
    expect(lineShapePlies(line, fen, 'first')).toEqual([0, 1, 2, 3]);
    expect(lineShape(line, 'you', fen, 'first')).toBe('you play exf5, they answer Rxf5, you play Bxf5 and they answer Bxf5');
  });
  it('a reply elsewhere on the board is still left out (the shape as before)', () => {
    const f = 'r2r2k1/1b6/8/8/4B3/2b5/1P6/6K1 w - - 0 1';
    expect(lineShapePlies(['Bxb7', 'Bxb2', 'Bxa8', 'Rxa8'], f, 'first')).toEqual([0, 2, 3]);
  });
});
