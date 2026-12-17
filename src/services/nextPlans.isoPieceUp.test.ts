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

it('mid-exchange: gxf5 with …cxb3 to come is still a piece up for Black (game 1 ply 51)', () => {
  // After gxf5 the raw count is level, but Black's c4 pawn takes the b3 knight next move.
  const f = structurePlanFact('r5k1/4p3/1p3bpp/3R1P2/1rp5/1NP2P1P/PK6/4R3 b - - 0 26', 'b');
  expect(f?.text ?? '').not.toMatch(/keep pieces on|drift into the endgame/);
});
