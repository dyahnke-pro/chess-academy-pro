// A centre pawn that kicks a piece off a centre square keeps it from coming
// back (Danya v4 26ZXZEiudhA game 1, …d5 against the knight on e4).
import { it, expect } from 'vitest';
import { computeMoveFundamentals } from './moveFundamentals';

it('…d5 kicks the knight off e4 and keeps it from coming back while it stands', () => {
  const fen = 'rnbq2k1/ppp1prb1/3p2pp/8/3PN3/2P2N1P/PP3PP1/R1BQK2R b KQ - 0 9';
  const t = computeMoveFundamentals(fen, 'd5', 'black').find((f) => f.id === 'tempo');
  expect(t?.led).toBe('kicks their knight off e4, gaining time, and from d5 the pawn keeps it from coming back to e4');
});

it('a flank pawn that kicks a knight off e5 says no centre clause (control)', () => {
  const fen = 'r1bq1rk1/ppp1bppp/3p1n2/4n3/3NP3/1BN5/PPP2PPP/R1BQ1RK1 w - - 5 9';
  const t = computeMoveFundamentals(fen, 'f4', 'white').find((f) => f.id === 'tempo');
  expect(t?.led).toBe('kicks their knight off e5, gaining time');
});
