// Mirror build 7, -FRuDd_oXz4 #208: against …f5 there is more than one good answer.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

// The game board after 13.g3: Black to move; his line starts …f5.
const FEN = 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 13';
const L = (rank: number, evaluation: number, moves: string[]): AnalysisLine => ({ rank, evaluation, mate: null, moves });
// The bench's depth-20 reads before and after …f5.
const BEFORE = [L(1, 12, ['h5f6', 'd1e2', 'h7h6']), L(2, 43, ['f8e8', 'f3d2', 'h5f6'])];
const AFTER = [L(1, 193, ['f3g5', 'h5f6', 'e4f5', 'e5e4']), L(2, 134, ['e4f5', 'c8f5', 'f3g5', 'e5e4']), L(3, 0, ['e3g5', 'e7e8', 'e4f5']), L(4, -50, ['f3d2', 'f5e4', 'd2e4'])];
const run = (after: AnalysisLine[]) => habitMoments({ fenBefore: FEN, san: 'f5', history: [], student: 'w', before: BEFORE, after, every: null, clock: null }).find((x) => x.kind === 'punish-many');

describe('punish-many', () => {
  it('the row board: Ng5 and exf5 both punish …f5', () => {
    const m = run(AFTER);
    expect(m).toBeDefined();
    if (!m) return;
    expect(renderHabitMoment(m, 'f5', 'k')).toBe("Their f5 can be punished in more than one way: Ng5 and exf5 both leave you a pawn or more ahead by the engine's count. Ng5 is the strongest; choose the one you can calculate to the end.");
  });
  it('control: only one reply keeps a pawn — not said', () => {
    expect(run([AFTER[0], { ...AFTER[1], evaluation: 40 }, AFTER[2]])).toBeUndefined();
  });
  it('control: their move cost nothing (the board was already that good for you) — not said', () => {
    const m = habitMoments({ fenBefore: FEN, san: 'f5', history: [], student: 'w', before: [L(1, 190, ['f7f5', 'f3g5']), L(2, 200, ['h5f6', 'd1e2'])], after: AFTER, every: null, clock: null }).find((x) => x.kind === 'punish-many');
    expect(m).toBeUndefined();
  });
});
