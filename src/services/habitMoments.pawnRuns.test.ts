// The passed pawn that runs: their king is outside its square, counting the
// student's own rook on the road as a move (Danya v4 26ZXZEiudhA game 1,
// 31…h5 with the rook on h3 and their king on b2).
import { it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

const run = (fen: string, san: string) => habitMoments({ fenBefore: fen, san, history: [], student: 'b', before: [], after: [], every: null, clock: null } as never);

it('…h5: four steps and one to clear the rook off h3, their king six moves from h1', () => {
  const m = run('2r3k1/4p3/1R3b1p/5Pp1/8/1PP1RP1r/1K6/8 b - - 0 31', 'h5').find((x) => x.kind === 'pawn-runs');
  expect(m).toMatchObject({ kind: 'pawn-runs', pawn: 'h5', promo: 'h1', steps: 4, clear: [{ square: 'h3', piece: 'r' }], king: 'b2', kingMoves: 6 });
  expect(renderHabitMoment(m!, '…h5', 'k')).toBe('…h5 sets your passed pawn running: four steps to h1, plus one more to clear your own rook on h3 out of its road, and their king on b2 is six moves from h1, too far to catch it. Count the king\'s moves before you react to their threats.');
});

it('their king near the queening square: no race claimed (control)', () => {
  expect(run('2r3k1/4p3/1R3b1p/5Pp1/8/1PP1RP1r/6K1/8 b - - 0 31', 'h5').some((x) => x.kind === 'pawn-runs')).toBe(false);
});
