// A piece up, the isolated pawn's "keep pieces on" is not the plan (Danya v4
// 26ZXZEiudhA game 1, 27.axb3: Black a bishop up with the e7 pawn isolated).
import { it, expect } from 'vitest';
import { structurePlanFact } from './nextPlans';

it('a piece up: no "keep pieces on / don\'t drift into the endgame" for the isolated e7', () => {
  const f = structurePlanFact('r5k1/4p3/1p3bpp/3R1P2/1r6/1PP2P1P/1K6/4R3 b - - 0 27', 'b');
  expect(f?.text ?? '').not.toMatch(/keep pieces on|drift into the endgame/);
});

it('level material keeps the isolated-pawn advice (control)', () => {
  // the same board with White's bishop on d4 instead of nothing: material level
  const f = structurePlanFact('r5k1/4p3/1p3bpp/3R1P2/1r1B4/1PP2P1P/1K6/4R3 b - - 0 27', 'b');
  expect(f?.text ?? '').toMatch(/isolated pawn on e7/);
});
