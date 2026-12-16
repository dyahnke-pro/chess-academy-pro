// The long diagonal (mirror 26ZXZEiudhA #127): …Bf6 and …Bd6 both hold, and
// on f6 the bishop keeps the long diagonal, aimed at their pawn on c3.
// Control: with nothing of theirs down the diagonal, no aim is said.
import { describe, it, expect } from 'vitest';
import { moveDifference } from './weighedMoves';

describe('the bishop square that keeps the long diagonal', () => {
  it('the row board: f6 aims at c3', () => {
    const d = moveDifference('r5k1/2p1p3/1p4pp/p2Rbb2/5r2/1NP4P/PP3PP1/2K4R b - - 0 19', 'Bf6', 'Bd6', 'your', { a: null, b: null });
    expect(d?.kind).toBe('activity');
    expect(d?.text).toMatch(/from f6 it stands on the long diagonal, aimed at their pawn on c3/);
  });
  it('control: the diagonal empty of their units, no aim', () => {
    const d = moveDifference('r5k1/2p1p3/1p4pp/p2Rbb2/5r2/1N5P/P4PP1/2K4R b - - 0 19', 'Bf6', 'Bd6', 'your', { a: null, b: null });
    expect(d?.text ?? '').not.toMatch(/long diagonal/);
  });
});
