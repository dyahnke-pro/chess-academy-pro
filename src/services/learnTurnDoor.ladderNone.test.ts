import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { NO_PROOF } from './proof';
import { NAMES_NO_MOVE } from './studentMoveNaming';
import { onLearnTurn, type LearnTurnTag } from './coachDecisionEvents';
import { decideTurn, type LaneFixture } from '../test/learnDoorFixtures';

// THE SILENT CORRECTION TURN (hand-walk 2026-12-17: 5.a3 hung the knight and
// nothing was said — the door held its correction lanes `ladder-owns` while
// the ladder came back empty). The ladder owns the correction's slots only
// when it was built; a turn whose ladder is `none` speaks the door's own lanes.
// Real board: 1.e4 d5 2.Nc3 d4 3.a3?? — the knight on c3 is attacked by the
// d4 pawn and the student's move left it there.
const board = new Chess();
for (const m of ['e4', 'd5', 'Nc3', 'd4', 'a3', 'dxc3']) board.move(m);
const FEN = board.fen();
const mistake: LaneFixture = {
  lane: 'mistake', text: 'Your move left the knight hanging, and their pawn on c3 just took it.',
  fen: FEN, squares: ['c3'], role: 'teach', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.description,
};
const tag = (ladder: LearnTurnTag['ladder']): LearnTurnTag => ({ kind: 'late', ply: 4, slipCp: 300, priceSettled: true, price: null, midExchange: null, decision: null, whyUnit: null, ladder });

function heldWhy(ladder: LearnTurnTag['ladder']): { spoke: readonly string[]; why: string | undefined } {
  const rows: Array<{ heldWhy?: Record<string, string> }> = [];
  const off = onLearnTurn((r) => rows.push(r as { heldWhy?: Record<string, string> }));
  try {
    const d = decideTurn([mistake], '', undefined, null, null, false, tag(ladder));
    return { spoke: d.spoke, why: rows.at(-1)?.heldWhy?.mistake };
  } finally { off(); }
}

describe('the correction slots are the ladder\'s only when it was built', () => {
  it('no ladder (none): the door\'s own mistake lane speaks — never a silent correction', () => {
    const r = heldWhy('none');
    expect(r.spoke).toContain('mistake');
    expect(r.why).toBeUndefined();
  });
  it('a built ladder owns the slot: the lane is held ladder-owns', () => {
    const r = heldWhy('built');
    expect(r.spoke).not.toContain('mistake');
    expect(r.why).toBe('ladder-owns');
  });
  it('not known yet (the instant wave): held for the ladder', () => {
    expect(heldWhy(null).why).toBe('ladder-owns');
  });
});
