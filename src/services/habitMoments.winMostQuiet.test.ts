// Several moves win: the quiet best nets more than the grab (Danya v4
// 26ZXZEiudhA game 0, Nge5 nets a knight, Rxd1 only a pawn). Saved depth-12 reads.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

const L = (ls: Array<{ evaluation: number; moves: string[] }>): AnalysisLine[] => ls.map((l, i) => ({ ...l, mate: null, rank: i + 1 }) as AnalysisLine);
const FEN = 'r2rb1k1/2p1n1pp/pp2R3/5p2/P2P1PN1/1P1B1N1P/2P2P2/R2n2K1 w - - 0 25';
const before = L([
  { evaluation: 496, moves: ['g4e5', 'e7d5', 'a1d1', 'd5f4', 'e6e7', 'f4h3', 'g1f1', 'b6b5'] },
  { evaluation: 486, moves: ['e6e7', 'f5g4', 'h3g4', 'd1c3', 'e7c7', 'c3d5', 'd3c4', 'e8f7'] },
  { evaluation: 464, moves: ['g4h2', 'e7d5', 'a1d1', 'd5f4', 'e6e1', 'f4h3', 'g1f1', 'h3f4'] },
  { evaluation: 383, moves: ['a1d1', 'f5g4', 'h3g4', 'e7d5', 'f4f5', 'g8f8', 'd3e4', 'd5f4'] },
]);
const after = L([{ evaluation: 494, moves: ['e7d5', 'a1d1', 'b6b5', 'g1h2', 'd5f4', 'd3f5', 'b5a4', 'e6e7'] }]);

describe('win the most, a quiet best against the grab', () => {
  // The settled count of the depth-12 lines does not bear out "a knight
  // against a pawn" (the best line gives two pawns back), so the pieces are
  // not named: the engine's gap is said.
  it('Nge5 gains clearly more than the grab Rxd1', () => {
    const m = habitMoments({ fenBefore: FEN, san: 'Nge5', history: [], student: 'w', before, after }).find((x) => x.kind === 'win-most');
    expect(m).toBeTruthy();
    expect(renderHabitMoment(m!, 'Nge5', 'k')).toBe('More than one move keeps an edge here, so look for the one that wins the most: Nge5 gains clearly more than Rxd1.');
  });
  it('the grab played is not the best: nothing (control)', () => {
    const m = habitMoments({ fenBefore: FEN, san: 'Rxd1', history: [], student: 'w', before, after: L([{ evaluation: 383, moves: ['f5g4', 'h3g4'] }]) }).find((x) => x.kind === 'win-most');
    expect(m).toBeUndefined();
  });
});

describe('win the most: the pieces named when the count agrees', () => {
  it('a best line netting more than the grab names both', () => {
    // Same board; a best line where the knight is kept, against the grab's pawn.
    const b2 = L([
      { evaluation: 496, moves: ['g4e5', 'e7d5', 'a1d1', 'b6b5', 'g1h2'] },
      { evaluation: 383, moves: ['a1d1', 'f5g4', 'h3g4', 'e7d5', 'f4f5', 'g8f8', 'd3e4', 'd5f4'] },
    ]);
    const m = habitMoments({ fenBefore: FEN, san: 'Nge5', history: [], student: 'w', before: b2, after }).find((x) => x.kind === 'win-most');
    expect(renderHabitMoment(m!, 'Nge5', 'k')).toBe('More than one move keeps an edge here, so look for the one that wins the most: Nge5 nets a knight, Rxd1 only a pawn.');
  });
});
