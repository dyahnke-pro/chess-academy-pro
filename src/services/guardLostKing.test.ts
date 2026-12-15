// The king does the pawn's job (mirror -FRuDd_oXz4 #44): g3 leaves h3 without
// a pawn guard, and the king on h2 guards it.
import { describe, it, expect } from 'vitest';
import { guardLost } from './squareReads';
import { renderGuardLost } from './teachingSentence';

const say = (fen: string, san: string): string | null => {
  const g = guardLost(fen, san);
  return g ? renderGuardLost({ mine: true, pawn: g.pawn, left: g.left, piece: g.piece, queenTo: g.queenTo ?? null, ...(g.king ? { king: g.king } : {}), ...(g.xray ? { xray: g.xray } : {}) }, san) : null;
};

describe('a pawn left behind that the king guards', () => {
  it('13.g3 with the king on h2', () => {
    expect(say('r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBN1P/P1P2PPK/R2Q1R2 w - - 4 13', 'g3'))
      .toBe('g3 leaves your pawn on h3 with no pawn to guard it, a lasting weakness. Your king on h2 stands beside it and covers it for now, which is what lets the push be played.');
  });
  it('the king on g1 does not reach h3: only the weakness is said', () => {
    expect(say('r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBN1P/P1P2PP1/R2Q1RK1 w - - 4 13', 'g3'))
      .toBe('g3 leaves your pawn on h3 with no pawn to guard it, a lasting weakness.');
  });
});

// f4 takes the pawn guard from the bishop their queen is lined up on (mirror #72–#76).
describe('a pawn move that takes the guard from a piece in a line piece\'s sights', () => {
  it('15.f4: the bishop on e3 loses its pawn guard with their queen on e7 behind two pawns', () => {
    expect(say('r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15', 'f4'))
      .toBe('f4 takes the pawn guard away from your bishop on e3, and their queen on e7 is lined up on it with only the pawns on e5 and e4 between. If that line opens, the bishop hangs, so it needs a guard first.');
  });
  it('their queen off the e-file: nothing is said about the bishop', () => {
    const t = say('r1bq1rk1/p1pn1ppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15', 'f4');
    expect(t ?? '').not.toMatch(/bishop on e3/);
  });
});
