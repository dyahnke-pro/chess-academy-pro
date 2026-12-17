import { describe, it, expect } from 'vitest';
import { lineTradeOff } from './lineTradeOff';
import { renderLineTradeOff } from './teachingSentence';

// mirror PmStO-m1Eu4 #73: Black to move after Nd2; the engine's depth-20 line …Ne5 Nc4 …Nxc4
const REAL = 'r1b2rk1/2qnbppp/pp1ppn2/8/P2QP3/2N4P/1PPN1PP1/R1BR1BK1 b - - 1 12';
const LINE = ['d7e5', 'd2c4', 'e5c4', 'd4c4', 'c7c4', 'f1c4', 'c8b7'];

describe('lineTradeOff', () => {
  it('reads …Ne5 Nc4 …Nxc4: the knight on c4 is one of two pieces hitting b6 and d6, traded off at once', () => {
    const t = lineTradeOff(REAL, LINE)!;
    expect(t).toMatchObject({ first: 'Ne5', arrives: 'Nc4', takes: 'Nxc4', piece: 'n', square: 'c4', pawns: ['b6', 'd6'], side: 'b' });
    expect(t.attackers.map((a) => a.square).sort()).toEqual(['c4', 'd4']);
    expect(renderLineTradeOff({ mine: true, subject: "The engine's …Ne5", arrivesSaid: 'Nc4', piece: t.piece, square: t.square, pawns: t.pawns, attackers: t.attackers.length }))
      .toBe("The engine's …Ne5 answers Nc4 by trading the knight off at once: on c4 it is one of two pieces hitting each of your pawns on b6 and d6.");
  });
  it('is silent when the arriving piece hits nothing, or the line does not take it', () => {
    // the engine's second line here: …Bb7 Nc4 …Rd8 — no trade on c4
    expect(lineTradeOff(REAL, ['c8b7', 'd2c4', 'f8d8', 'c1e3'])).toBeNull();
    // the start position: nothing arrives against a pawn
    expect(lineTradeOff('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ['e2e4', 'e7e5', 'g1f3'])).toBeNull();
  });
});
