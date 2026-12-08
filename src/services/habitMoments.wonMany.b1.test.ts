// Well ahead, many moves keep it: pick the simplest (2Mys0GRUgM4 23.c5 board).
import { it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

const L = (rows: Array<[number, string]>) => rows.map(([cp, u], k) => ({ rank: k + 1, evaluation: cp, mate: null, moves: u.split(' ') }));
it('five moves keep White winning: pick the safest, simplest', () => {
  const fen = '1r1r2k1/5p1p/1q4p1/p7/2PpP3/P2BbP2/1PQ1N1PP/1K1R3R w - - 6 23';
  const before = L([[474, 'c4c5 b6c6 d3c4 d8d7'], [468, 'b1a1 a5a4 e4e5 b6c5'], [465, 'e4e5 a5a4 b1a1 b6c5'], [460, 'e2c1 b8b7 c4c5 b6c7'], [420, 'g2g4 a5a4 b1a1 b6c5']]);
  const ms = habitMoments({ fenBefore: fen, san: 'Ka1', history: [], student: 'w', before, after: L([[468, 'a5a4 e4e5']]) });
  const m = ms.find((x) => x.kind === 'think-budget');
  expect(m).toMatchObject({ band: 'won-many' });
  expect(renderHabitMoment(m!, 'Ka1', 'k')).toMatch(/You are well ahead, and .* all keep it: pick the safest, simplest one/);
});
