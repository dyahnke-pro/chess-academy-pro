// The quiet wing (mirror -FRuDd_oXz4 #56, corrected): the queenside as it
// really stands after 13.g3 — quiet, not dead, and the pushes that would open it.
import { describe, it, expect } from 'vitest';
import { quietWing, quietWingAfter } from './wingWithoutPieces';
import { renderQuietWing } from './teachingSentence';
import { readBoardAll } from './boardComputers';

const BEFORE = 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBN1P/P1P2PPK/R2Q1R2 w - - 4 13';

describe('a quiet wing', () => {
  it('the game board after 13.g3: the queenside', () => {
    const q = quietWingAfter(BEFORE, 'g3');
    expect(q).toEqual({ wing: 'queenside', held: [{ square: 'b6', color: 'b' }], pushes: { w: ['c5'], b: ['c6', 'b5'] } });
    expect(renderQuietWing({ ...q!, student: 'w' })).toBe('The queenside is quiet for now: no pawns touch there, and the only unit under fire, their pawn on b6, has a pawn guarding it. Both kings are on the kingside, and that is where the play is. It opens only with a pawn push: c5 for you and …c6 or …b5 for them.');
  });
  it('the registry says it through the dead-wing computer', () => {
    const facts = readBoardAll('deadWing', { fenBefore: BEFORE, san: 'g3', student: 'w' });
    expect(facts.map((f) => f.text).join(' ')).toMatch(/^The queenside is quiet for now/);
  });
  it('not on a quiet piece move (the structure did not change)', () => {
    expect(quietWingAfter('r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 13', 'Nf6')).toBeNull();
  });
  it('not when pawns touch on the wing', () => {
    // their b-pawn on b5 touching c4
    expect(quietWing('r1b2rk1/p1p1qppp/3p2n1/1p1Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 w - - 0 14')).toBeNull();
  });
  it('not while a king lives on that wing or in the centre', () => {
    expect(quietWing('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')).toBeNull();
  });
});
