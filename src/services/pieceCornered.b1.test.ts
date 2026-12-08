// A piece short of squares (26ZXZEiudhA 24: "the bishop hangs and has few squares").
import { it, expect } from 'vitest';
import { pieceCornered } from './queenNet';

it('the f5 bishop, hit by the g4 pawn, has one or two safe squares', () => {
  // the board once Kxb2 answers the check (the gold board is White in check)
  const fen = 'r5k1/4p3/1p3bpp/2pR1b2/5rP1/2P2P1P/PK1N4/4R3 b - - 0 24';
  const p = pieceCornered(fen).find((x) => x.square === 'f5');
  expect(p).toBeTruthy();
  expect(p!.hitter).toBe('g4');
  expect(p!.safe.length).toBeGreaterThan(0);
  expect(p!.safe.length).toBeLessThanOrEqual(2);
});
it('a bishop with room is not cornered (the start, after 1.e4 d5 2.Bb5+ … nothing hit)', () => {
  expect(pieceCornered('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toEqual([]);
});
