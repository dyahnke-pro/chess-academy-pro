// A pawn whose step forward is merely covered can still move: it is not
// "cannot move" (Danya v4 26ZXZEiudhA game 1, 32.b4: f3–f4 is legal, the
// g5-pawn just takes it).
import { it, expect } from 'vitest';
import { frozenTarget } from './frozenTarget';

it('f3 can step to f4: the sentence names the pawn that takes it, never "cannot move"', () => {
  const t = frozenTarget('2r3k1/4p3/1R3b2/5Ppp/1P6/2P1RP1r/1K6/8 b - - 0 32', 'b');
  expect(t?.pawn).toBe('f3');
  expect(t!.text).not.toMatch(/cannot move|frozen in place/);
  expect(t!.text).toMatch(/your pawn on g5/);
});

it('the step is covered but their bishop on g3 takes back on f4: not frozen (control)', () => {
  const t = frozenTarget('2r3k1/4p3/1R3b2/5Ppp/1P6/2P1RPBr/1K6/8 b - - 0 32', 'b');
  expect(t?.pawn).not.toBe('f3');
});
