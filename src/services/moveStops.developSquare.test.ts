// A piece move that takes a developing square from a minor still at home
// (video 4 game 1, line board after Nd3: …Qd6 keeps the bishop on c1 off f4).
import { describe, it, expect } from 'vitest';
import { moveStops } from './moveStops';

describe('a developing square taken from their minor at home', () => {
  it('…Qd6: Bf4 now loses material to the rook on f7 and the queen on d6', () => {
    const fen = 'r1bq2k1/ppp1prb1/2n3pp/3p4/3P4/2PN1N1P/PP3PP1/R1BQK2R b KQ - 3 11';
    const s = moveStops(fen, 'Qd6', true).find((x) => x.kind === 'square' && x.san === 'Bf4');
    expect(s?.clause).toBe('takes f4 from their bishop on c1: Bf4 would now lose material to your rook on f7 and your queen on d6');
  });
  it('control: …Qe8 does not cover f4 — nothing about the bishop on c1', () => {
    const fen = 'r1bq2k1/ppp1prb1/2n3pp/3p4/3P4/2PN1N1P/PP3PP1/R1BQK2R b KQ - 3 11';
    expect(moveStops(fen, 'Qe8', true).some((x) => x.kind === 'square' && x.san === 'Bf4')).toBe(false);
  });
  it('control: a pawn move is not read here (…d5 against Bc4 is the pawn block\'s job)', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    expect(moveStops(fen, 'd5', true).some((x) => /would now lose material/.test(x.clause))).toBe(false);
  });
});

describe('a stopped knight attack that would also eye a hole', () => {
  it('…h6 stops Neg5, which would hit the rook on f7 and eye e6', () => {
    const fen = 'rnbq2k1/ppp1prbp/3p2p1/8/3PN3/5N1P/PPP2PP1/R1BQK2R b KQ - 0 8';
    const s = moveStops(fen, 'h6', true).find((x) => x.kind === 'attack');
    expect(s?.clause).toBe('stops Neg5, which would hit your rook on f7 and eye e6, a hole no pawn of yours can cover');
  });
  it('control: with the f-pawn on f7 to cover e6, no hole is said', () => {
    const fen = 'rnbq1rk1/ppp1ppbp/3p2p1/8/3PN3/5N1P/PPP2PP1/R1BQK2R b KQ - 0 8';
    expect(moveStops(fen, 'h6', true).some((x) => /a hole no pawn/.test(x.clause))).toBe(false);
  });
});
