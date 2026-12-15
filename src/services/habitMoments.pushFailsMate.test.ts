// Mirror build 7, -FRuDd_oXz4 #212: after Ng5, their pawn push hits a piece but fails to a capture with a mate threat.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

// The line board after …f5 (White to move); the move is Ng5.
const FEN = 'r1b2rk1/p1p1q1pp/1p1p2n1/3Ppp1n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 w - - 0 14';
const L = (rank: number, evaluation: number, moves: string[]): AnalysisLine => ({ rank, evaluation, mate: null, moves });
// The bench's reads before Ng5 and (depth 20) after it.
const BEFORE = [L(1, 181, ['f3g5', 'h5f6', 'e4f5']), L(2, 121, ['e4f5', 'c8f5', 'f3g5'])];
const AFTER = [L(1, 191, ['h5f6', 'e4f5', 'e5e4']), L(2, 338, ['f5f4', 'd1h5', 'h7h6', 'h5g6']), L(3, 345, ['h7h6', 'd1h5', 'f5f4'])];
const run = (after: AnalysisLine[]) => habitMoments({ fenBefore: FEN, san: 'Ng5', history: [], student: 'w', before: BEFORE, after, every: null, clock: null }).find((x) => x.kind === 'push-fails-mate');

describe('push-fails-mate', () => {
  it('the row board: …f4 hits the bishop on e3 but Qxh5 threatens mate on h7', () => {
    const m = run(AFTER);
    expect(m).toBeDefined();
    if (!m) return;
    expect(renderHabitMoment(m, 'Ng5', 'k')).toBe('After Ng5, their …f4 hits your bishop on e3, but it fails: Qxh5 takes their knight on h5 and threatens mate on h7. The engine rates …f4 about a pawn worse than …Nf6.');
  });
  it('control: the push costs them little — not said', () => {
    expect(run([AFTER[0], { ...AFTER[1], evaluation: 230 }])).toBeUndefined();
  });
  it('control: the capture in the line leaves no mate threat — not said', () => {
    // …h6 first: Qxh5 is not a capture of a piece after a push.
    expect(run([AFTER[0], AFTER[2]])).toBeUndefined();
  });
});
