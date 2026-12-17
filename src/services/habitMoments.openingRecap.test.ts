// The opening recap hands on the plan (mirror v4 26ZXZEiudhA game 0 #79): with
// development done, h3 and a4 took …Bg4 and …b5 away, and the d4 pawn, hit
// twice with no pawn guard, wants c3 once the knight on c3 steps off.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import { pawnGuardPlan } from './planIdeas';
import { Chess } from 'chess.js';

const GAME = ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qd6', 'd4', 'Nf6', 'Nf3', 'Nc6', 'h3', 'a6', 'Bc4', 'e6', 'O-O', 'Be7', 'Bg5', 'O-O'];
// The registry (boardComputers) fills the recap's guard from planIdeas' pawn-guard read.
const recap = (fen: string, san: string, history: string[]) => {
  const m = habitMoments({ fenBefore: fen, san, history, student: 'w', before: [], after: [] }).find((x) => x.kind === 'opening-recap');
  if (!m || m.kind !== 'opening-recap') return m;
  const c = new Chess(fen); c.move(san);
  return { ...m, guard: pawnGuardPlan(c.fen(), 'w', []) };
};

describe('opening recap: the pawn guard the plan needs', () => {
  it('a4: h3 and a4, then c3 secures d4 once the knight moves', () => {
    const m = recap('r1b2rk1/1pp1bppp/p1nqpn2/6B1/2BP4/2N2N1P/PPP2PP1/R2Q1RK1 w - - 4 10', 'a4', GAME);
    expect(m).toBeTruthy();
    expect(renderHabitMoment(m!, 'a4', 'k')).toMatch(/Next, your pawn on d4 wants a pawn guard: once your knight on c3 moves, c3 secures it\./);
  });
  it('control: no hard-pressed pawn, no guard (d4 hit once)', async () => {
    const { pawnGuardPlan } = await import('./planIdeas');
    // Black's knight on e7 instead of c6: d4 is hit by the queen alone.
    expect(pawnGuardPlan('r1b2rk1/1pp1nppp/p2qpn2/6B1/P1BP4/2N2N1P/1PP2PP1/R2Q1RK1 b - - 0 10', 'w', [])).toBeNull();
    expect(pawnGuardPlan('r1b2rk1/1pp1bppp/p1nqpn2/6B1/P1BP4/2N2N1P/1PP2PP1/R2Q1RK1 b - - 0 10', 'w', [])).toMatchObject({ pawn: 'd4', move: 'c3' });
  });
});
