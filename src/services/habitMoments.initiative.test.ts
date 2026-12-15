// Mirror build 7, -FRuDd_oXz4 #231 #235: the capture wins a pawn and hands
// them the initiative on the kingside.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

// Inside his line (…f5 Nxe5 …Nxe5): White to move, Qxh5.
const FEN = 'r1b2rk1/p1p1q1pp/1p1p4/3Pnp1n/2P1P3/3BB1PP/P1P2P1K/R2Q1R2 w - - 0 15';
const L = (evaluation: number, moves: string[]): AnalysisLine[] => [{ rank: 1, evaluation, mate: null, moves }];
// The bench's depth-20 line after Qxh5.
const AFTER = L(-216, ['f5e4', 'd3e2', 'f8f5', 'h5h4', 'e5f3', 'e2f3', 'e7h4', 'g3h4']);
const run = (after: AnalysisLine[]) => habitMoments({ fenBefore: FEN, san: 'Qxh5', history: [], student: 'w', before: [], after, every: null, clock: null }).find((x) => x.kind === 'pawn-for-initiative');

describe('pawn-for-initiative', () => {
  it('the row board: Qxh5 is a pawn up and about two pawns worse, their moves all at the king', () => {
    const m = run(AFTER);
    expect(m).toBeDefined();
    if (!m) return;
    expect(renderHabitMoment(m, 'Qxh5', 'k')).toBe("Qxh5 leaves you a pawn up, but the initiative is theirs: the engine's line goes …fxe4, …Rf5 and …Nf3+, all on the kingside, at your king on h2, and it has them about two pawns better. Material is not worth it when it hands over the attack.");
  });
  it('control: the engine has the student fine — not said', () => {
    expect(run(L(60, AFTER[0].moves))).toBeUndefined();
  });
  it('control: their moves are not at the king (no check, play on the other wing) — not said', () => {
    expect(run(L(-216, ['a7a5', 'd3e2', 'a5a4', 'h5h4', 'c8a6', 'e2f3']))).toBeUndefined();
  });
});
