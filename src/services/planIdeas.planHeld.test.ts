import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { planHeld, ownBeforeOf } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

// Mirror -FRuDd_oXz4 #78 / #364 / #367: 14.Ng1 freed the f-pawn for f4, 14…Nd7 came, and 15.h4 was played
// instead. The prepared break is held back, and that is said as a board fact.
const GAME = ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'd4', 'Bb4', 'd5', 'Ne7', 'Bd3', 'd6', 'O-O', 'Bxc3', 'bxc3', 'Ng6', 'h3', 'O-O', 'c4', 'b6', 'Be3', 'Qe7', 'Kh2', 'Nh5', 'g3', 'Nf6', 'Ng1', 'Nd7'];
const boardAfter = (sans: string[]): string => { const c = new Chess(); for (const s of sans) c.move(s); return c.fen(); };

describe('planHeld — the prepared break, held back', () => {
  it('Ng1 made f4 possible; h4 is played first', () => {
    const own = ownBeforeOf([...GAME, 'h4']);
    expect(own?.san).toBe('Ng1');
    const p = planHeld(own!, { fenBefore: boardAfter(GAME), san: 'h4' });
    expect(p).toMatchObject({ kind: 'plan-held', side: 'w', move: 'h4', held: 'f4', by: 'Ng1', hits: 'e5' });
    expect(renderPlanIdea(p!, 'w', 'k')).toBe('Your Ng1 made f4 possible, and you hold it back: h4 comes first. The break against their pawn on e5 is still there for later. A move made with one plan in mind does not bind you to it: the plan can change with the reply.');
  });
  it('silent when the prepared break is the move played', () => {
    const own = ownBeforeOf([...GAME, 'f4']);
    expect(planHeld(own!, { fenBefore: boardAfter(GAME), san: 'f4' })).toBeNull();
  });
  it('silent when the move is a piece move, or a pawn on the other wing', () => {
    const own = ownBeforeOf([...GAME, 'a4']);
    expect(planHeld(own!, { fenBefore: boardAfter(GAME), san: 'a4' })).toBeNull();
    expect(planHeld(own!, { fenBefore: boardAfter(GAME), san: 'Qh5' })).toBeNull();
  });
});
