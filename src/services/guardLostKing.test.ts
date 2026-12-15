// The king does the pawn's job (mirror -FRuDd_oXz4 #44): g3 leaves h3 without
// a pawn guard, and the king on h2 guards it.
import { describe, it, expect } from 'vitest';
import { guardLost } from './squareReads';
import { renderGuardLost } from './teachingSentence';

const say = (fen: string, san: string): string | null => {
  const g = guardLost(fen, san);
  return g ? renderGuardLost({ mine: true, pawn: g.pawn, left: g.left, piece: g.piece, queenTo: g.queenTo ?? null, ...(g.king ? { king: g.king } : {}) }, san) : null;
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
