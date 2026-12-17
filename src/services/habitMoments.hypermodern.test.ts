// The hypermodern start (Danya v4 26ZXZEiudhA game 1, 1.e4 …g6): the centre
// is theirs to build, the bishop on g7 strikes at it from a distance.
import { it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

const run = (fen: string, san: string, student: 'w' | 'b') => habitMoments({ fenBefore: fen, san, history: [], student, before: [], after: [], every: null, clock: null } as never);
const E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

it('1.e4 …g6: let them build the centre, the bishop from g7', () => {
  const m = run(E4, 'g6', 'b').find((x) => x.kind === 'hypermodern');
  expect(m).toMatchObject({ bishop: 'g7', pawns: ['e4'] });
  expect(renderHabitMoment(m!, '…g6', 'k')).toMatch(/hypermodern start: let them build the centre with their pawn on e4/);
});

it('1.e4 …e5 or 1.e4 …g5 is no hypermodern start (control)', () => {
  expect(run(E4, 'e5', 'b').some((x) => x.kind === 'hypermodern')).toBe(false);
  expect(run(E4, 'g5', 'b').some((x) => x.kind === 'hypermodern')).toBe(false);
});
