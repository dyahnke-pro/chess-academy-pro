// central-squares (Danya gold plan, 26ZXZEiudhA 18: "look for central squares
// the pieces can occupy"; 18…: "the manoeuvres aim to put every piece on its
// best central square"), on the boards with their stored engine reads.
import { describe, it, expect } from 'vitest';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const uci = (s: string): string[] => s.split(' ');
describe('central-squares', () => {
  it('18.? White: Ne5 is a central square no black pawn hits, and the best line plays it', () => {
    const fen = 'r2r2k1/2pb1ppp/ppn1p2q/2Nn4/P1BP4/1P3N1P/2P2PP1/R2QR1K1 w - - 0 18';
    const lines = [{ moves: uci('c5a6 h6f4 f3e5 c6e5 e1e5 d7c6'), cp: 98, mate: null }, { moves: uci('c5d7 d8d7 a1c1 d5f4'), cp: 55, mate: null }];
    const p = planIdeas({ fen, prior: null, lines }).find((x) => x.kind === 'central-squares' && x.side === 'w');
    expect(p).toMatchObject({ moves: ['Ne5'] });
    expect(renderPlanIdea(p!, 'w', 'k')).toBe('Your knight has a central square to go to: Ne5, where no pawn of theirs hits it. Put the pieces on central squares first.');
  });
  it('after 18.Nd3, both knights can reach e5 (Black to move)', () => {
    const fen = 'r2r2k1/2pb1ppp/ppn1p2q/3n4/P1BP4/1P1N1N1P/2P2PP1/R2QR1K1 b - - 1 18';
    const lines = [{ moves: uci('d5c3 d1c1 h6c1 a1c1'), cp: -107, mate: null }, { moves: uci('a6a5 d3e5 d7e8 a1c1'), cp: 22, mate: null }];
    const p = planIdeas({ fen, prior: null, lines }).find((x) => x.kind === 'central-squares' && x.side === 'w');
    expect(p?.kind === 'central-squares' && [...p.moves].sort()).toEqual(['Nde5', 'Nfe5']);
  });
  it('silent with no read', () => {
    expect(planIdeas({ fen: 'r2r2k1/2pb1ppp/ppn1p2q/2Nn4/P1BP4/1P3N1P/2P2PP1/R2QR1K1 w - - 0 18', prior: null, lines: [] }).some((x) => x.kind === 'central-squares')).toBe(false);
  });
});
