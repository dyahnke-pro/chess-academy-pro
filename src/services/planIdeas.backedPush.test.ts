// The pawn behind the push (mirror -FRuDd_oXz4 #79): a pawn goes to a square
// their piece attacks because a pawn of its own guards it.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { planIdeas, stepDoes } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const does = (fen: string, san: string) => { const c = new Chess(fen); const side = c.turn(); const m = c.move(san); return stepDoes(fen, m, c.fen(), side); };

describe('a pawn push backed by its neighbour', () => {
  // the game board before 15.h4: their queen on e7 looks at h4, the pawn on g3 guards it
  const FEN = 'r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15';
  it('h4: backed by the pawn on g3 against their queen on e7', () => {
    expect(does(FEN, 'h4')).toContainEqual({ k: 'backed', pawn: 'g3', against: { piece: 'q', square: 'e7' } });
  });
  it('said in the plan sentence, with what comes next', () => {
    const after = new Chess(FEN); after.move('h4');
    const ideas = planIdeas({ fen: after.fen(), prior: { fenBefore: FEN, san: 'h4' },
      lines: [{ moves: ['d7c5', 'h4h5', 'g6h8'], cp: -15, mate: null }], priorLines: [{ moves: ['d1h5', 'd7f6'], cp: 10, mate: null }] });
    const t = ideas.filter((p) => p.kind === 'practical-move').map((p) => renderPlanIdea(p, 'w', 'k'));
    expect(t).toEqual(['h4 is backed by your pawn on g3 against their queen on e7, then h5 hits their knight on g6: a fair plan. The engine prefers Qh5, a little better.']);
  });
  it('not said when nothing of theirs attacks the square', () => {
    // their queen on e8 instead: h4 is not attacked and their knight on h8: nothing hits h4
    expect(does('r1b1qrkn/p1pn1ppp/1p1p4/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15', 'h4').some((d) => d.k === 'backed')).toBe(false);
  });
  it('not said when the square is hit and no pawn guards it', () => {
    // no pawn on g3: h4 would simply hang to the queen
    expect(does('r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB2P/P1P2PPK/R2Q1RN1 w - - 3 15', 'h4').some((d) => d.k === 'backed')).toBe(false);
  });
});
