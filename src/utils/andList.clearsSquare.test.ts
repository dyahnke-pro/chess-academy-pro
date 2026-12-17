// A left-out move that clears the square a said move lands on is said too
// (Danya v4 26ZXZEiudhA game 1, 34…h3: the rook on h1 must step off before
// …h1=Q; "h2 and h1=Q two moves later" hid it).
import { it, expect } from 'vitest';
import { lineShape } from './andList';

const PASS = '2r3k1/4p3/R4b2/5Pp1/1P6/1KP1RP1p/8/7r b - - 0 35';

it('the rook stepping off h1 is said before the pawn queens there', () => {
  const s = lineShape(['…h2', 'Kc2', '…Rf1', 'Kd2', '…h1=Q', 'Kd3'], 'you', PASS, 'first');
  expect(s).toMatch(/Rf1/);
  expect(s).toMatch(/h1=Q/);
});

it('a piece landing where another piece left is shaped as before (control)', () => {
  // the queen goes to f3 after the knight left it: a piece move, nothing added
  const s = lineShape(['Bxf7+', 'Kxf7', 'Ng5+', 'Kg8', 'Qf3'], 'you', 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4', 'first');
  expect(s).not.toMatch(/Ng5/);
});
