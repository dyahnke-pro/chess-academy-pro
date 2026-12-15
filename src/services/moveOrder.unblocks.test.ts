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

describe('moveOrder — answering a check from the square the next move needs', () => {
  const fen = 'r5k1/p1p2ppp/3p4/2pPP1rP/2P2Q2/3B4/P1P1NP2/R1R2K1q w - - 1 26';
  // The engine's line after Ng1: …Rxg1+ Ke2.
  const after: AnalysisLine = { rank: 1, evaluation: 500, mate: null, moves: ['g5g1', 'f1e2'] };
  it('control: the follow-up is not the engine\'s own next move — not said', () => {
    expect(moveOrder(fen, 'Ng1', 'f1e2', none, none, 'student', true)).toBeNull();
  });
  it('Ng1 blocks the check and gives the king e2 (-FRuD #306)', () => {
    const out = moveOrder(fen, 'Ng1', 'f1e2', after, none, 'student', true);
    expect(out?.text).toBe("Ng1 answers the check and clears e2 for your king: Ke2 comes next in the engine's line.");
    expect(out?.squares).toEqual(expect.arrayContaining(['e2', 'g1', 'f1']));
  });
  it('control: in check, a follow-up that does not use the vacated square is the check, not an order', () => {
    expect(moveOrder(fen, 'Ng1', 'f4g5', { ...after, moves: ['g5g1', 'f4g5'] }, none, 'student', true)).toBeNull();
  });
  it('control: held (Learn) names no follow-up', () => {
    expect(moveOrder(fen, 'Ng1', 'f1e2', after, none, 'student', false)).toBeNull();
  });
});

describe('moveOrder — why the king needs the square the move frees', () => {
  // His line …Re8: Rfc1 …Re5 Kf1 …Rg5 (the engine's own line at depth 20).
  const fen = 'r1b1r1k1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 w - - 2 21';
  const xLine: AnalysisLine = { rank: 1, evaluation: -16, mate: null, moves: ['e8e5', 'g2f1', 'e5g5', 'e4e5', 'g5e5'] };
  it('Rfc1 makes Kf1 possible, and Kf1 leaves the g-file before …Rg5 comes with check (-FRuD #281)', () => {
    const out = moveOrder(fen, 'Rfc1', 'g2f1', xLine, none, 'student', true);
    expect(out?.text).toBe('Rfc1 comes first because it makes Kf1 possible: before it, Kf1 could not be played. Kf1 in turn takes your king out of the way of …Rg5: with the king still on g2, that move would be check.');
  });
  it('control: no engine line after the move — only the order is said', () => {
    const out = moveOrder(fen, 'Rfc1', 'g2f1', none, none, 'student', true);
    expect(out?.text).toBe('Rfc1 comes first because it makes Kf1 possible: before it, Kf1 could not be played.');
  });
  it('control: their next move is no check on the old square — only the order is said', () => {
    const quiet: AnalysisLine = { rank: 1, evaluation: -16, mate: null, moves: ['e8e5', 'g2f1', 'c8d7'] };
    const out = moveOrder(fen, 'Rfc1', 'g2f1', quiet, none, 'student', true);
    expect(out?.text).toBe('Rfc1 comes first because it makes Kf1 possible: before it, Kf1 could not be played.');
  });
});
