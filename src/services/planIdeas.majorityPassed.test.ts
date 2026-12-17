// A pawn already passed is not a majority's candidate (Danya v4 26ZXZEiudhA
// game 1, after 38.Kxc3 …Rc1+ Rc2: the h2-pawn queens, it does not "push for
// a passed pawn" — and e7 + g5 against f5 + f3 is no majority).
import { it, expect } from 'vitest';
import { planIdeas } from './planIdeas';

const ideas = (fen: string) => planIdeas({ fen, prior: null, lines: [] });

it('a passer on the seventh is not counted in a kingside majority', () => {
  const fen = '6k1/4p3/8/5Pp1/1P6/2K2P2/2R4p/2r5 b - - 2 39';
  expect(ideas(fen).find((p) => p.kind === 'majority-push')).toBeUndefined();
});

it('a real majority still reads (control: three against two, none passed)', () => {
  const fen = '6k1/5ppp/8/8/8/6P1/5P1P/6K1 b - - 0 1';
  const fen2 = '6k1/4pppp/8/8/8/6P1/5P1P/6K1 b - - 0 1';
  expect(ideas(fen).find((p) => p.kind === 'majority-push')).toBeUndefined();
  expect(ideas(fen2).find((p) => p.kind === 'majority-push')).toBeDefined();
});
