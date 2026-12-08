// central-squares (Danya gold plan, 26ZXZEiudhA 18: "look for central squares
// the pieces can occupy"; 18…: "the manoeuvres aim to put every piece on its
// best central square"), on the boards with their stored engine reads.
import { describe, it, expect } from 'vitest';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const uci = (s: string): string[] => s.split(' ');
describe('central-squares', () => {
  it('after …b6 kicks the c5 knight, its central square: Ne4 (no black pawn hits it)', () => {
    const fen = 'r2r2k1/2pb1ppp/ppn1p2q/2Nn4/P1BP4/1P3N1P/2P2PP1/R2QR1K1 w - - 0 18';
    const lines = [{ moves: uci('c5a6 h6f4 f3e5 c6e5 e1e5 d7c6'), cp: 98, mate: null }, { moves: uci('c5d7 d8d7 a1c1 d5f4'), cp: 55, mate: null }];
    const prior = { fenBefore: 'r2r2k1/1ppb1ppp/p1n1p2q/2Nn4/P1BP4/1P3N1P/2P2PP1/R2QR1K1 b - - 7 17', san: 'b6' };
    const p = planIdeas({ fen, prior, lines }).find((x) => x.kind === 'central-squares' && x.side === 'w');
    // …b6 kicked the knight on c5: new on this board.
    expect(p?.kind === 'central-squares' && p.moves).toEqual(['Ne4']);
  });
  it('after 18.Nd3, both knights can reach e5 (Black to move)', () => {
    const fen = 'r2r2k1/2pb1ppp/ppn1p2q/3n4/P1BP4/1P1N1N1P/2P2PP1/R2QR1K1 b - - 1 18';
    const lines = [{ moves: uci('d5c3 d1c1 h6c1 a1c1'), cp: -107, mate: null }, { moves: uci('a6a5 d3e5 d7e8 a1c1'), cp: 22, mate: null }];
    const prior = { fenBefore: 'r2r2k1/2pb1ppp/ppn1p2q/2Nn4/P1BP4/1P3N1P/2P2PP1/R2QR1K1 w - - 0 18', san: 'Nd3' };
    const p = planIdeas({ fen, prior, lines }).find((x) => x.kind === 'central-squares' && x.side === 'w');
    // Nd3 made the jump to e5 new (Nfe5 was there before: not repeated).
    expect(p?.kind === 'central-squares' && p.moves).toEqual(['Nde5']);
  });
  it('silent with no move that changed it (no prior)', () => {
    const fen = 'r2r2k1/2pb1ppp/ppn1p2q/3n4/P1BP4/1P1N1N1P/2P2PP1/R2QR1K1 b - - 1 18';
    expect(planIdeas({ fen, prior: null, lines: [{ moves: uci('a6a5 d3e5'), cp: 22, mate: null }] }).some((x) => x.kind === 'central-squares')).toBe(false);
  });
  it('silent with no read', () => {
    expect(planIdeas({ fen: 'r2r2k1/2pb1ppp/ppn1p2q/2Nn4/P1BP4/1P3N1P/2P2PP1/R2QR1K1 w - - 0 18', prior: null, lines: [] }).some((x) => x.kind === 'central-squares')).toBe(false);
  });
});

describe('central-squares on the r1 gold board (26ZXZEiudhA r1#40, after 17.Nc5)', () => {
  it('White just manoeuvred Nc5; the engine plays Ne5, a central square no pawn hits', () => {
    const fen = 'r2r2k1/1ppb1ppp/p1n1p2q/2Nn4/P1BP4/1P3N1P/2P2PP1/R2QR1K1 b - - 7 17';
    const prior = { fenBefore: 'r2r2k1/1ppb1ppp/p1n1p2q/3n4/P1BPN3/1P3N1P/2P2PP1/R2QR1K1 w - - 6 17', san: 'Nc5' };
    const lines = [{ moves: uci('d7c8 a4a5 b7b6 a5b6 c7b6'), cp: 32, mate: null }, { moves: uci('b7b6 c5a6 h6f4 f3e5 c6e5'), cp: 90, mate: null }, { moves: uci('a8b8 c4d5 e6d5 f3e5 c6e5'), cp: 99, mate: null }];
    const p = planIdeas({ fen, prior, lines }).find((x) => x.kind === 'central-squares' && x.side === 'w');
    expect(p?.kind === 'central-squares' && p.moves).toContain('Ne5');
  });
});
