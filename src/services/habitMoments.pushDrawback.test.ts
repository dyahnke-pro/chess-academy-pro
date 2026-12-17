// A pawn push's drawback is a hole near the king, never a square their own
// pawn stands on three ranks away (Danya v4 26ZXZEiudhA game 1, 28…g5: "their
// rook on d5 eyes f5, beside your king" — f5 holds their pawn).
import { it, expect } from 'vitest';
import { habitMoments } from './habitMoments';

const run = (fenBefore: string, san: string) => habitMoments({ fenBefore, san, history: [], student: 'b', before: [], after: [], every: null, clock: null } as never);

it('28…g5: no push-drawback on f5 (their pawn) or h5 (three ranks off)', () => {
  expect(run('2r3k1/4p3/1p3bpp/3R1P2/1r6/1PP1RP1P/1K6/8 b - - 2 28', 'g5').some((m) => m.kind === 'push-drawback')).toBe(false);
});

it('…g6 off the castled king with their bishop on the long diagonal still says it (control)', () => {
  // …g6 leaves f6 and h6 without a pawn; their bishop on c3 eyes f6 beside the king
  const ms = run('r4rk1/ppp2ppp/8/8/8/2B5/PPP2PPP/R4RK1 b - - 0 1', 'g6');
  expect(ms.some((m) => m.kind === 'push-drawback')).toBe(true);
});
