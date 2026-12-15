// Gap D1 — the pawn structure by name, with its plans, said when it forms.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { namedStructureFormed, namedStructureLine } from './namedStructure';

const after = (sans: string[]): string => { const c = new Chess(); for (const s of sans) c.move(s); return c.fen(); };

describe('namedStructureFormed', () => {
  it('3.e5 makes the French chain, said from Black\'s seat with both plans', () => {
    const s = namedStructureFormed(after(['e4', 'e6', 'd4', 'd5']), 'e5');
    expect(s?.name).toBe('french-chain');
    expect(namedStructureLine(s!, 'b')).toBe('That makes it the French pawn chain. Your plan is to hit the chain at its base with …c5, then at its head with …f6. Theirs is to use the space the chain gives on the kingside and attack there with f4 and f5');
  });
  it('the QGD exchange makes the Carlsbad structure', () => {
    expect(namedStructureFormed(after(['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5']), 'exd5')?.name).toBe('carlsbad');
  });
  it('d5 against …e5 makes the King\'s Indian chain', () => {
    expect(namedStructureFormed(after(['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5']), 'd5')?.name).toBe('kid-chain');
  });
  it('is said once, when the move creates it, never on a move after', () => {
    expect(namedStructureFormed(after(['e4', 'e6', 'd4', 'd5', 'e5']), 'c5')).toBeNull();
  });
  it('a structure that is not on the board is never named', () => {
    expect(namedStructureFormed(new Chess().fen(), 'e4')).toBeNull();
  });
});

// A plan's break is checked on the board (mirror of -FRuDd_oXz4 #36: with the
// b-pawn gone and …b6 played, "c5 can never work").
import { namedStructureStanding as standing2, namedStructureLine as line2 } from './namedStructure';
describe('a held break is said as held', () => {
  it('KID chain, White has no b-pawn and Black has b6 + d6: c5 is held', () => {
    const fen = 'r1bq1rk1/p1p2ppp/1p1p1nn1/3Pp3/2P1P3/3B1N1P/P1P2PP1/R1BQ1RK1 w - - 0 11';
    const s = standing2(fen, 'Be3');
    expect(s?.held?.w).toEqual({ square: 'c5', guards: ['b6', 'd6'] });
    const t = line2(s!, 'w', true);
    expect(t).toContain('but c5 is held for now: their pawns on b6 and d6 cover it and no pawn of yours can back the push');
    expect(t).not.toContain('Your plan is to open the queenside');
  });
  it('with a b-pawn to back it the plan stands as before', () => {
    const fen = 'r1bq1rk1/ppp2ppp/3p1nn1/3Pp3/2P1P3/3B1N1P/PP3PP1/R1BQ1RK1 w - - 0 11';
    const s = standing2(fen, 'Be3');
    expect(s?.held?.w).toBeUndefined();
    expect(line2(s!, 'w', true)).toContain('Your plan is to open the queenside with c5 against the base on d6');
  });
});
