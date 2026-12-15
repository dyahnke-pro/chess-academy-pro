// Mirror build 6, -FRuDd_oXz4 #39: "X makes Y possible" also says what Y is
// for when Y unblocks a pawn whose push hits an enemy pawn.
import { describe, it, expect } from 'vitest';
import { moveOrder } from './moveOrder';
import type { AnalysisLine } from '../types';

const none: AnalysisLine = { rank: 1, evaluation: 0, moves: [], mate: null };

describe('moveOrder — what the enabled move is for', () => {
  it('Kh2 makes Ng1 possible, and Ng1 unblocks the f-pawn for f4 against e5', () => {
    const out = moveOrder('r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PP1/R2Q1RK1 w - - 2 12', 'Kh2', 'f3g1', none, none, 'student', true);
    expect(out?.text).toBe('Kh2 comes first because it makes Ng1 possible: before it, Ng1 could not be played. Ng1 in turn unblocks your pawn on f2, so f4 can come against their pawn on e5.');
    expect(out?.squares).toEqual(expect.arrayContaining(['f2', 'f4', 'e5']));
  });
  it('held (Learn): the follow-up is not named, so no tail', () => {
    const out = moveOrder('r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PP1/R2Q1RK1 w - - 2 12', 'Kh2', 'f3g1', none, none, 'student', false);
    expect(out?.text).not.toMatch(/unblocks|Ng1|f4/);
  });
  it('control: Bd2 makes Rc1 possible, and the rook unblocks no pawn', () => {
    const out = moveOrder('r1b2r2/ppp1kp1p/2p5/b7/3P4/P1n5/1PP2PPP/R1B1KB1R w KQ - 0 12', 'Bd2', 'a1c1', none, none, 'student', true);
    expect(out?.text).toBe('Bd2 comes first because it makes Rc1 possible: before it, Rc1 could not be played.');
  });
  it('control: the freed push would just lose the pawn — no tail', () => {
    // After Kh2 Ng1 here, f4 is taken by the e5-pawn and nothing takes back.
    const out = moveOrder('6k1/8/8/4p3/8/5N2/5PP1/6K1 w - - 0 1', 'Kh2', 'f3g1', none, none, 'student', true);
    expect(out?.text).toBe('Kh2 comes first because it makes Ng1 possible: before it, Ng1 could not be played.');
  });
});
