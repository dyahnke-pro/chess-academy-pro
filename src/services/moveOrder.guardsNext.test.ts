// Mirror build 9, -FRuDd_oXz4 #244: g4 at once meets …Qh4+ and …Bxg4 (the
// engine's line); f3 first guards g4, and the engine plays g4 after it.
import { describe, it, expect } from 'vitest';
import { moveOrder } from './moveOrder';
import type { AnalysisLine } from '../types';

const FEN = 'r1b2rkn/p1p1qppp/1p1p4/2nPp2P/2P1P3/3BB1P1/P1P2P1K/R2Q1RN1 w - - 1 17';
const afterF3: AnalysisLine = { rank: 1, evaluation: 0, mate: null, moves: ['f7f6', 'g3g4', 'g7g6', 'h5g6', 'h7g6', 'g1e2', 'h8f7'] };
const g4First: AnalysisLine = { rank: 1, evaluation: -289, mate: null, moves: ['e7h4', 'h2g2', 'c8g4', 'f2f3', 'g4d7', 'f3f4', 'f7f5', 'e3c5', 'b6c5'] };

describe('moveOrder — the guard the next push needs', () => {
  it('f3 guards g4, so g4 can follow; g4 at once loses the pawn to …Qh4+ and …Bxg4', () => {
    const out = moveOrder(FEN, 'f3', 'g3g4', afterF3, g4First, 'student', true);
    expect(out?.text).toBe('f3 has to come first: it guards g4, so g4 can follow safely. g4 straight away would lose the pawn to …Qh4+ and …Bxg4.');
  });
  it('control: a move that does not guard g4 says nothing of the kind', () => {
    const out = moveOrder(FEN, 'Rb1', 'g3g4', afterF3, g4First, 'student', true);
    expect(out?.text ?? '').not.toMatch(/guards g4/);
  });
  it('held (Learn): the push is not named', () => {
    const out = moveOrder(FEN, 'f3', 'g3g4', afterF3, g4First, 'student', false);
    expect(out?.text).not.toMatch(/g4/);
  });
});
