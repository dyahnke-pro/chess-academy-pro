// The idea right, the timing wrong (Danya v4 26ZXZEiudhA game 1, after 12.Qd3:
// …b6 before …Qd6). Reads: the bench's Stockfish 18 depth 12, saved here.
import { it, expect } from 'vitest';
import { moveOrder } from './moveOrder';
import type { AnalysisLine } from '../types';

const line = (pv: string[], cp: number): AnalysisLine => ({ rank: 1, evaluation: cp, moves: pv, mate: null } as AnalysisLine);
const FEN = 'r1bq2k1/ppp1p1b1/2n3pp/2Np4/3P1r2/2PQ1N1P/PP3PP1/R3K2R b KQ - 1 12';
const afterB6 = line(['d3b5', 'd8d6', 'c5a6', 'f4e4', 'e1f1', 'e4e6', 'a6c7', 'd6c7', 'b5d5'], -542);
const afterQd6 = line(['d3e3', 'g6g5', 'e1c1', 'b7b6', 'g2g3', 'f4f6', 'c5d3', 'c8f5', 'd3e5', 'a8f8', 'e5c6', 'd6c6', 'g3g4'], -490);

it('a small engine price and nothing on the board: the order, with no maxim appended (David 12-16: no opinions)', () => {
  const mo = moveOrder(FEN, 'b6', 'd8d6', afterB6, afterQd6, 'student', true, true);
  expect(mo?.text).toBe('…b6 first — …Qd6 straight away would run into Qe3, and the engine rates it about half a pawn worse.');
  expect(mo?.text).not.toMatch(/decides/);
});

it('held on the live board (the follow-up not named): no principle tail (control)', () => {
  const mo = moveOrder(FEN, 'b6', 'd8d6', afterB6, afterQd6, 'student', false, true);
  expect(mo?.text ?? '').not.toMatch(/decides/);
});
