// A COSTLY BOOK DEPARTURE IS A CORRECTION, AND THE LADDER SAYS IT (the coach
// persona, COACH-PERSONA §3, fix C step 1). Was (2026-11-18): the door spoke
// the verdict and "theory plays c3 here" together. The persona changed both on
// purpose: on a correction the verdict, what the move allowed and the habit are
// the mistake ladder's one producer (`ladder-owns`), and the book move names
// the student's better move unasked, which Learn never does — it waits for
// Show me, and the theory is Review's / the Theory button's (turnSlots
// LEARN_LANE_RULE.bookMove). No separate "you left the book" either way.
import { describe, it, expect } from 'vitest';
import { onLearnTurn, type LearnTurnRow } from './coachDecisionEvents';
import { NO_PROOF } from './proof';
import { NAMES_NO_MOVE } from './studentMoveNaming';
import { decideTurn, type LaneFixture } from '../test/learnDoorFixtures';

const FEN = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/N4N2/PPPP1PPP/R1BQK2R b KQkq - 3 4';
const verdict: LaneFixture = { lane: 'mistake', text: 'Your move was an inaccuracy: the knight on a3 does nothing for the centre.', fen: FEN, squares: ['a3'], proof: NO_PROOF.stated, namesStudentMove: NAMES_NO_MOVE };
const book: LaneFixture = { lane: 'bookMove', text: 'That left the book: theory plays c3 here, to back up d4 and take the centre.', fen: FEN, squares: ['c3', 'd4'], proof: NO_PROOF.stated, namesStudentMove: NAMES_NO_MOVE, role: 'teach' };
const turn = { kind: 'late' as const, ply: 6, slipCp: 65, priceSettled: true, price: null, midExchange: null, decision: null };

describe('a costly book departure', () => {
  it('the ladder owns the why; the book move waits for the tap', () => {
    const rows: LearnTurnRow[] = [];
    const off = onLearnTurn((r) => rows.push(r));
    let spoke: string[] = [];
    try { spoke = decideTurn([verdict, book], '', undefined, null, null, false, turn).spoke; } finally { off(); }
    expect(spoke).not.toContain('mistake');
    expect(spoke).not.toContain('bookMove');
    expect(rows.at(-1)?.heldWhy?.mistake).toBe('ladder-owns');
    expect(rows.at(-1)?.heldWhy?.bookMove).toBeDefined();
  });
  it('a departure that costs nothing says no book line', () => {
    const d = decideTurn([book], '', undefined, null, null, false, { ...turn, slipCp: null });
    expect(d.spoke).not.toContain('bookMove');
  });
});
