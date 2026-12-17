// A sound pawn step in front of the mover's own king is said with its price
// (video 4 game 1: …h6 takes g5 from the knight, the king on g8 loosened a
// little — worth it).
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const said = (fen: string, san: string, after: Array<[number, string]>, prior: Array<[number, string]>): string[] => {
  const c = new Chess(fen); c.move(san);
  return planIdeas({ fen: c.fen(), prior: { fenBefore: fen, san },
    lines: after.map(([cp, m]) => ({ moves: m.split(' '), cp, mate: null })), priorLines: prior.map(([cp, m]) => ({ moves: m.split(' '), cp, mate: null })) })
    .filter((p) => p.kind === 'practical-move').map((p) => renderPlanIdea(p, 'b', 'k'));
};

describe('the pawn step in front of the king, weighed', () => {
  const FEN = 'rnbq2k1/ppp1prbp/3p2p1/8/3PN3/5N1P/PPP2PP1/R1BQK2R b KQ - 0 8';
  it('…h6: the small loosening in front of the king on g8, named with the engine price (no "fair plan" opinion)', () => {
    const t = said(FEN, 'h6', [[30, 'e4g3 b8d7 e1g1 b7b6'], [29, 'c1e3 b8d7 c2c4 b7b6']], [[2, 'd6d5 e4c5 b8c6 c2c3'], [12, 'd8f8 e4g5 f7f6']]);
    expect(t.join(' ')).toMatch(/with a small loosening in front of your king on g8\. The engine prefers/);
    expect(t.join(' ')).not.toMatch(/fair plan/);
  });
  it('control: …Qf8 is no pawn step — no loosening said', () => {
    const t = said(FEN, 'Qf8', [[30, 'e4g5 f7f6 d1d3'], [29, 'c1e3 b8d7']], [[2, 'd6d5 e4c5 b8c6 c2c3'], [12, 'h7h6 c1e3']]);
    expect(t.some((x) => /loosening/.test(x))).toBe(false);
  });
});
