// Won on the engine, not simple in practice: one quiet move keeps the win (475QvJRimkI 23…Rh8).
import { it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

const L = (rows: Array<[number, string]>) => rows.map(([cp, u], k) => ({ rank: k + 1, evaluation: cp, mate: null, moves: u.split(' ') }));
const fen = '2kq1r2/pp1nn2Q/2p2pp1/4b3/2N1P3/2PB1R2/PP4P1/5R1K b - - 2 24';
const before = L([[-307, 'f8h8 f3h3 h8h7 h3h7 e5c7 d3e2'], [-3, 'd7c5 h7h3 c8c7 c4e5 f8h8 b2b4'], [12, 'b7b5 c4e5 f8h8 h7h8 d8h8 f3h3'], [45, 'e5c7 f3h3 b7b5 f1d1 c8b8 c4e3'], [94, 'c8b8 f3h3 e5c7 d3c2 d8e8 h1g1']]);
it('only the quiet …Rh8 keeps Black winning: practically far from simple', () => {
  const ms = habitMoments({ fenBefore: fen, san: 'Nc5', history: [], student: 'w', before, after: L([[3, 'h7h3 c8c7']]) });
  const m = ms.find((x) => x.kind === 'won-not-simple');
  expect(m).toMatchObject({ mine: false, only: 'Rh8', next: 'Nc5' });
  expect(renderHabitMoment(m!, 'Nc5', 'k')).toMatch(/won for them, but only Rh8 keeps it there.*no longer clearly winning\.$/);
});
it('not when two moves keep the win', () => {
  const ms = habitMoments({ fenBefore: fen, san: 'Nc5', history: [], student: 'w', before: L([[-307, 'f8h8 f3h3'], [-302, 'd7c5 h7h3']]), after: L([[3, 'h7h3 c8c7']]) });
  expect(ms.some((x) => x.kind === 'won-not-simple')).toBe(false);
});
