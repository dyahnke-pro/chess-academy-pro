import { describe, expect, it } from 'vitest';
import { computeMoveFacets, NO_TEACHING_CONTEXT } from './reviewFullData';
import { NO_SECOND_READ } from './inaccuracyCall';
import { facetLines } from '../test/reviewFacetLines';

// A PIECE OFFERED ON PURPOSE IS NOT A WARNING (review walk of David's own
// speedrun game, 2026-12-02, ply 34 — 17…Nc3, the move White resigned to).
// The turn said "Your move is a sacrifice — compensation: their king is stuck
// in the centre with the files opening around it" and, five sentences later,
// "Careful — your knight on c3 is hanging. Nothing guards it, so they can take
// it": the coach calling the winning move a blunder beside its own praise.
//
// Neither computer was wrong about the BOARD — c3 really is takeable; the
// warning was wrong about the MOVE. Subsumption cannot settle it: `loose`
// ranks 78 with stakes against `sac` at 72 with none, so the warning wins and
// the compensation is the sentence that goes.
const BEFORE = '3q1rk1/Q4ppp/4p3/3np3/3nB3/5P2/Pr1N1P1P/2R1K1R1 b - - 1 17';
const AFTER = '3q1rk1/Q4ppp/4p3/4p3/3nB3/2n2P2/Pr1N1P1P/2R1K1R1 w - - 2 18';

function facetsFor(evaluation: number, preMoveEval: number): string[] {
  return facetLines(computeMoveFacets({
    secondReads: NO_SECOND_READ, seenFundamentals: new Set(), teaching: NO_TEACHING_CONTEXT,
    fenBefore: BEFORE, fenAfter: AFTER, san: 'Nc3', ply: 34,
    moverColor: 'black', playerColor: 'black', studentColorWB: 'b',
    evaluation, preMoveEval, costCp: null, heardVerdict: null, classification: 'good', bestMoveSan: null,
    prevCap: { square: null, capturedValue: 0, net: 0 }, allSans: [],
    forcedRunStartPly: null, forcedRunFact: null, playedLineEarlierUci: null,
    playedLineUci: [], bestLineUci: [], replyBestSan: null, replyEvaluation: null,
  }));
}

describe('a compensated sacrifice is not warned about as hanging', () => {
  it('17…Nc3: the knight it offers on c3 gets no "Careful — hanging"', () => {
    // Black is winning here (White resigned); white-POV eval is negative.
    const lines = facetsFor(-650, -600).join(' ');
    expect(lines).toMatch(/\[sac\]/);
    expect(lines).not.toMatch(/knight on c3 is (hanging|hit)/);
    expect(lines).not.toMatch(/knight on c3 (has lost|just lost)/);
  });

  it('with no compensation to name, the warning still speaks', () => {
    // The same board with the mover two pawns down after the move: there is no
    // computed compensation, so the offer is a real blunder and is called out.
    const lines = facetsFor(250, -600).join(' ');
    expect(lines).not.toMatch(/\[sac\]/);
    expect(lines).toMatch(/knight on c3/);
  });
});
