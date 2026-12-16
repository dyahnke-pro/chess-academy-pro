// Mirror build 9, -FRuDd_oXz4 #39: the king step gets g3 ready to meet
// to …Nh5 — from h2 the king guards h3, which g3 at once would drop to …Bxh3.
import { describe, it, expect } from 'vitest';
import { moveOrder } from './moveOrder';
import type { AnalysisLine } from '../types';

const FEN = 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PP1/R2Q1RK1 w - - 2 12';
// The engine's read of the board after Kh2 with …Nh5 (the all-move read).
const afterNh5: AnalysisLine = { rank: 1, evaluation: -12, mate: null, moves: ['f6h5', 'g2g3', 'h5f6', 'd1e2', 'f6d7', 'f3d2'] };
// Its main line, where g3 is not the answer to their next move.
const afterMain: AnalysisLine = { rank: 1, evaluation: -25, mate: null, moves: ['f6d7', 'a1b1', 'd7c5', 'f3g1', 'f7f5', 'e4f5'] };
// g3 played instead of Kh2: the engine takes on h3.
const g3First: AnalysisLine = { rank: 1, evaluation: -244, mate: null, moves: ['c8h3', 'f1e1', 'h3g4', 'e3c1', 'f6d7', 'g1g2'] };

describe('moveOrder — the answer the move readies', () => {
  it('Kh2 gets g3 ready to meet to …Nh5: the king guards h3', () => {
    const out = moveOrder(FEN, 'Kh2', 'g2g3', afterNh5, g3First, 'student', true);
    expect(out?.text).toBe('Kh2 first: it gets g3 ready to meet …Nh5 by keeping their knight out of f4, since from h2 your king guards h3. g3 straight away would have run into …Bxh3, and the pawn on h3 would simply have dropped.');
  });
  it('control: g3 is not the answer to their next move in the line — the plain order', () => {
    const out = moveOrder(FEN, 'Kh2', 'g2g3', afterMain, g3First, 'student', true);
    expect(out?.text).not.toMatch(/ready to meet/);
    expect(out?.text).toMatch(/…Bxh3/);
  });
  it('control: held (Learn) never names the answer', () => {
    const out = moveOrder(FEN, 'Kh2', 'g2g3', afterNh5, g3First, 'student', false);
    expect(out?.text).not.toMatch(/Nh5|g3/);
  });
  it('control: Y is no answer to their move (Bd3 then Nxe5 after …c6)', () => {
    const fen = 'r1bqk2r/ppppnppp/5n2/3Pp3/1b2P3/2N2N2/PPP2PPP/R1BQKB1R w KQkq - 0 1';
    const x: AnalysisLine = { rank: 1, evaluation: 50, mate: null, moves: ['c7c6', 'f3e5', 'c6d5', 'e4d5'] };
    const y: AnalysisLine = { rank: 1, evaluation: -100, mate: null, moves: ['f6e4', 'c3e4', 'd7d6'] };
    const out = moveOrder(fen, 'Bd3', 'f3e5', x, y, 'student', true);
    expect(out?.text ?? '').not.toMatch(/ready to meet/);
  });
  it('control: a move that does not guard the dropped square says no readies', () => {
    // Qe2 instead of Kh2: the queen on e2 does not guard h3.
    const out = moveOrder(FEN, 'Qe2', 'g2g3', afterNh5, g3First, 'student', true);
    expect(out?.text ?? '').not.toMatch(/ready to meet/);
  });
});
