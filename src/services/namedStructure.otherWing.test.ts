// With the plan's own break held, the break on the other wing is named
// (mirror -FRuDd_oXz4 #35, #36: c5 never works, so the play is on the kingside).
import { describe, it, expect } from 'vitest';
import { namedStructureStanding, namedStructureLine } from './namedStructure';

describe('the break on the other wing', () => {
  it('the game board before 12.Kh2: c5 is held, so the break is f4 against e5', () => {
    const fen = 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PP1/R2Q1RK1 w - - 2 12';
    const s = namedStructureStanding(fen, 'Kh2');
    expect(s?.instead?.w).toEqual({ square: 'f4', hits: 'e5' });
    expect(namedStructureLine(s!, 'w', true)).toContain('Your plan would be to open the queenside with c5 against the base on d6, but c5 is held for now: their pawns on b6 and d6 cover it and no pawn of yours can back the push. So your break is on the other wing: f4, against their pawn on e5.');
  });
  it('with a b-pawn to back c5 nothing is held and no other wing is named', () => {
    const fen = 'r1b2rk1/ppp1qppp/3p1nn1/3Pp3/2P1P3/3BBN1P/PP3PP1/R2Q1RK1 w - - 2 12';
    const s = namedStructureStanding(fen, 'Kh2');
    expect(s?.instead).toBeUndefined();
    expect(namedStructureLine(s!, 'w', true)).not.toContain('other wing');
  });
  it('no f-pawn left: the break is held and no other break is claimed', () => {
    const fen = 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P3P1/R2Q1RK1 w - - 2 12';
    const s = namedStructureStanding(fen, 'Kh2');
    expect(s?.held?.w?.square).toBe('c5');
    expect(s?.instead?.w).toBeUndefined();
  });
  it('whose plan is easier: their …f5 can come, your c5 cannot (mirror #361, #362)', () => {
    const fen = 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PP1/R2Q1RK1 w - - 2 12';
    const s = namedStructureStanding(fen, 'Kh2');
    expect(s?.freer).toBe('b');
    expect(namedStructureLine(s!, 'w', true)).toMatch(/Theirs is to attack on the kingside with …f5 and a pawn storm\. Their break can still be played and your c5 cannot, so theirs is the easier plan for now: what counts is whose plan can be carried out, not who has more space$/);
  });
  it('both breaks free: nobody has the easier plan', () => {
    const fen = 'r1b2rk1/ppp1qppp/3p1nn1/3Pp3/2P1P3/3BBN1P/PP3PP1/R2Q1RK1 w - - 2 12';
    expect(namedStructureStanding(fen, 'Kh2')?.freer).toBeUndefined();
  });
});
