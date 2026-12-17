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

// Mirror PmStO-m1Eu4 #218: what the structure's name means, read off its pawns.
import { namedStructureBasisLine, namedShapeFormed, namedShapeStanding, namedShapeLine } from './namedStructure';
describe('what the name means', () => {
  it('the Scheveningen centre is said with its pawns and the traded files (Black seat)', () => {
    const fen = 'r1bq1rk1/pp1nbppp/3ppn2/1B6/P2QP3/2N2N2/1PP2PPP/R1B2RK1 w - - 1 9';
    const s = standing2(fen, 'Rd1');
    expect(s?.name).toBe('scheveningen');
    expect(namedStructureBasisLine(s!, 'b')).toBe('The Scheveningen centre is your pawns on d6 and e6 against their pawn on e4, with your c-pawn and their d-pawn gone, as in the open Sicilian.');
    expect(namedStructureBasisLine(s!, 'w')).toBe('The Scheveningen centre is their pawns on d6 and e6 against your pawn on e4, with their c-pawn and your d-pawn gone, as in the open Sicilian.');
  });
  it('the French chain names both chains and no gone pawn', () => {
    const s = namedStructureFormed(after(['e4', 'e6', 'd4', 'd5']), 'e5');
    expect(namedStructureBasisLine(s!, 'w')).toBe('The French pawn chain is your pawns on d4 and e5 against their pawns on d5 and e6.');
  });
});

// Mirror PmStO-m1Eu4 #59, #61, #227: the Hedgehog's four pawns while their c-pawn is still on c2.
describe('the shape with one pawn elsewhere', () => {
  const before = 'r1b2rk1/1pqnbppp/p2ppn2/8/P2QP3/2N2N1P/1PP2PP1/R1BR1BK1 b - - 1 11';
  it('…b6 makes the Hedgehog shape; with c4 it would be the Hedgehog and the Maróczy bind', () => {
    const s = namedShapeFormed(before, 'b6');
    expect(s?.name).toBe('hedgehog');
    expect(s?.stands).toBe('c2');
    expect(namedShapeLine(s!, 'b')).toBe('Your pawns on a6, b6, d6 and e6 make the shape of the Hedgehog, but their c-pawn stands on c2, not c4. With that pawn on c4, it would be the Hedgehog itself, and their pawns on c4 and e4 would make the Maróczy bind.');
  });
  it('the true Hedgehog (c4 on the board) is not called a shape', () => {
    const fen = 'r1b2rk1/1pqnbppp/p2ppn2/8/P1PQP3/2N2N1P/1P3PP1/R1BR1BK1 b - - 0 11';
    expect(namedShapeFormed(fen, 'b6')).toBeNull();
    expect(namedShapeStanding(fen, 'b6')).toBeNull();
    expect(namedStructureFormed(fen, 'b6')?.name).toBe('hedgehog');
  });
  it('without …b6 there is no shape', () => {
    expect(namedShapeStanding(before, 'h6')).toBeNull();
  });
});

// Mirror PmStO-m1Eu4 #15, #247: the set-up before the open Sicilian's trade.
describe('the set-up before the trade', () => {
  const ply10 = 'r1bqkb1r/pp1npppp/3p1n2/1Bp5/P3P3/2N2N2/1PPP1PPP/R1BQK2R b KQkq - 2 5';
  it('…e6 sets up the Scheveningen while c5 and d2 still stand', () => {
    const s = namedShapeFormed(ply10, 'e6');
    expect(s?.kind).toBe('trade');
    expect(namedShapeLine(s!, 'b')).toBe('Your pawns on d6 and e6 set up the Scheveningen centre: once your c-pawn and their d-pawn are traded, it stands.');
  });
  it('…g6 sets up the Dragon structure', () => {
    const s = namedShapeFormed(ply10, 'g6');
    expect(namedShapeLine(s!, 'b')).toBe('Your pawns on d6 and g6 set up the Dragon structure: once your c-pawn and their d-pawn are traded, it stands.');
  });
  it('a quiet move that makes no set-up says nothing', () => {
    expect(namedShapeFormed(ply10, 'a6')).toBeNull();
  });
  it('once the trade is made the structure itself is named, not the set-up', () => {
    const fen = 'r1bqk2r/pp1nbppp/3ppn2/1Bp5/P2PP3/2N2N2/1PP2PPP/R1BQ1RK1 b kq - 0 7';
    expect(namedShapeFormed(fen, 'cxd4')).toBeNull();
  });
});
