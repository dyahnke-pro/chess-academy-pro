// Mirror build 7, -FRuDd_oXz4 #187: g7 is under fire and the dark-squared
// bishop that would cover the holes is gone.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

// Inside his line (… Qxb4 …Nd5): White to move, Qg4.
const FEN = 'r1bqk2r/pppp1ppp/8/3nP3/1Q6/8/PPP2PPP/R1B1KB1R w KQkq - 1 9';
const L = (moves: string[]): AnalysisLine[] => [{ rank: 1, evaluation: 180, mate: null, moves }];
const run = (fen: string, after: AnalysisLine[]) => habitMoments({ fenBefore: fen, san: 'Qg4', history: [], student: 'w', before: [], after, every: null, clock: null }).find((x) => x.kind === 'colour-gone');

describe('colour-gone', () => {
  it('the row board: Qg4 hits g7, …g6 leaves f6 and h6, and they have no dark-squared bishop', () => {
    const m = run(FEN, L(['g7g6', 'c1g5', 'f7f6', 'e5f6']));
    expect(m).toBeDefined();
    if (!m) return;
    expect(renderHabitMoment(m, 'Qg4', 'k')).toBe("Qg4 hits their pawn on g7, and their dark-squared bishop is gone: the engine's defence, …g6, leaves f6 and h6 with no pawn and no bishop of theirs to cover them, and your dark-squared bishop has no rival there.");
  });
  it('control: they still have the dark-squared bishop (on f8) — not said', () => {
    expect(run('r1bqkb1r/pppp1ppp/8/3nP3/1Q6/8/PPP2PPP/R1B1KB1R w KQkq - 1 9', L(['g7g6', 'c1g5', 'f7f6', 'e5f6']))).toBeUndefined();
  });
  it('control: the engine defends another way (the king steps up) — not said', () => {
    expect(run(FEN, L(['e8f8', 'c1g5', 'd8e8']))).toBeUndefined();
  });
});
