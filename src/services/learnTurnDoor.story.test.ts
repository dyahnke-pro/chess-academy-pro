import { describe, it, expect, vi } from 'vitest';
import { Chess } from 'chess.js';
import { NO_PROOF } from './proof';
import { NAMES_NO_MOVE } from './studentMoveNaming';
import { STORY_LANE, DNA_BEAT, LEARN_MOMENT_LOCK } from './learnTurnDoor';
import { onLearnTurn } from './coachDecisionEvents';
import { decideTurn, type LaneFixture } from '../test/learnDoorFixtures';
// The door's mechanics, tested over every lane: which lanes speak in Learn is
// the slot rules' own table (turnSlots.lanes.test.ts).
vi.mock('./turnSlots', async (orig) => ({ ...(await orig<typeof import('./turnSlots')>()), laneMaySpeak: () => true }));


// THE OPENING'S STORY IN THE DOOR (OS-3, 2026-10-19). On a calm opening move
// the story is the teaching, each beat where it belongs in the turn — the
// crossroads in front of the student last; a verdict turn or a trade in
// progress keeps it for a calm move.
const board = new Chess();
for (const m of ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nb3']) board.move(m);
const FEN = board.fen();
const fact = (lane: LaneFixture['lane'], text: string, squares: string[] = []): LaneFixture => ({ lane, text, fen: FEN, squares, role: 'teach', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.description });
const cost = fact(STORY_LANE['structure-cost'], "That's the price of …e5: no pawn of yours can cover d5 again, and their knight on c3 is one move from it.", ['d5', 'c3']);
const theirs = fact(STORY_LANE['their-setup'], "They've gone for the English Attack: in master games from here they usually castle long.");
const roads = fact(STORY_LANE.fork, 'A real crossroads: from here master games split into the Najdorf and the Scheveningen — each its own kind of position.');

describe('the opening story in the door', () => {
  it('every beat has a lane, and the crossroads is the last thing in a turn', () => {
    expect(DNA_BEAT[STORY_LANE.fork]).toBe('now');
    expect(DNA_BEAT[STORY_LANE['structure-cost']]).toBe('but');
    expect(DNA_BEAT[STORY_LANE.identity]).toBe('name');
  });
  it('a calm opening move says no story — Learn speaks on an error or a real decision (David 2026-11-18)', () => {
    const rows: Array<{ heldWhy?: Record<string, string> }> = [];
    const off = onLearnTurn((r) => rows.push(r as { heldWhy?: Record<string, string> }));
    try {
      const d = decideTurn([roads, theirs, cost], '', undefined, null, null, false, { kind: 'instant', ply: 12, slipCp: null, priceSettled: true, price: null, midExchange: null, decision: null });
      // Both states of the moment lock (David 2026-12-02 unlocked it): locked,
      // the story waits for an error or a decision; unlocked, it speaks.
      if (LEARN_MOMENT_LOCK) {
        expect(d.spoke).toEqual([]);
        expect(rows.at(-1)?.heldWhy?.[STORY_LANE.fork]).toBe('quiet-turn');
      } else {
        expect(d.spoke.length).toBeGreaterThan(0);
      }
    } finally { off(); }
  });
  it('a verdict turn keeps the story for a calm move; the price of the move rides with its verdict', () => {
    const d = decideTurn([roads, theirs, cost], '', undefined, null, null, false, { kind: 'late', ply: 12, slipCp: 300, priceSettled: true, price: null, midExchange: null, decision: null });
    expect(d.spoke).not.toContain(STORY_LANE.fork);
    expect(d.spoke).not.toContain(STORY_LANE['their-setup']);
    // FIX C step 1: the move's price is the correction's cause — the ladder's.
    expect(d.held).toContain(STORY_LANE['structure-cost']);
  });
  it('a trade in progress keeps even the move\'s price for after it, with the reason', () => {
    const rows: Array<{ heldWhy?: Record<string, string> }> = [];
    const off = onLearnTurn((r) => rows.push(r as { heldWhy?: Record<string, string> }));
    try {
      const d = decideTurn([roads, theirs, cost], '', undefined, null, null, false, { kind: 'instant', ply: 12, slipCp: 300, priceSettled: true, price: null, midExchange: 'd5', decision: null });
      expect(d.spoke).toEqual([]);
      // FIX C step 1: the price is the ladder's whatever the trade.
      expect(rows.at(-1)?.heldWhy?.[STORY_LANE['structure-cost']]).toBe('ladder-owns');
    } finally { off(); }
  });
});
