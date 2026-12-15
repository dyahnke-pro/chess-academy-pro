// Mirror build 6, -FRuDd_oXz4 #351: they grab a pawn and the student's attack
// moves first — priced by the engine's reads before and after the move.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

// The game board before Black's move 36 (…Rxa2 was played); bench r3, depth 20.
const FEN = '5k2/p1p2r2/3p3p/2pP4/5NR1/8/P1r2PK1/4R3 b - - 0 36';
const line = (rank: number, cp: number, moves: string[]): AnalysisLine => ({ rank, evaluation: cp, mate: null, moves });
const BEFORE = [line(1, 279, ['f7f5', 'e1h1', 'h6h5']), line(2, 364, ['c2a2', 'f4e6', 'f8e8']), line(3, 367, ['h6h5', 'f4e6', 'f8e8'])];
const AFTER = [line(1, 369, ['f4e6', 'f8e8', 'e6c5', 'e8f8']), line(2, 244, ['g2g3', 'f7f5', 'f4e6'])];
const run = (before: AnalysisLine[], after: AnalysisLine[], history: string[] = []) =>
  habitMoments({ fenBefore: FEN, san: 'Rxa2', history, student: 'w', before, after, every: null, clock: null }).find((x) => x.kind === 'grab-lets-attack');

describe('grab-lets-attack', () => {
  it('the row board: …Rxa2 grabs a pawn, the engine prefers …Rf5, and Ne6+ comes with check', () => {
    const m = run(BEFORE, AFTER);
    expect(m).toBeDefined();
    if (!m) return;
    expect(renderHabitMoment(m, 'Rxa2', 'k')).toBe('Their …Rxa2 takes a pawn, but the engine prefers …Rf5 by about a pawn: your reply Ne6+ comes with check, so your attack moves first. A pawn is not worth a move when the king is under fire.');
  });
  it('control: no engine read before or after — not said', () => {
    expect(run([], AFTER)).toBeUndefined();
    expect(run(BEFORE, [])).toBeUndefined();
  });
  it('control: the grab is the engine\'s own best move — not said', () => {
    expect(run([line(1, 364, ['c2a2', 'f4e6'])], AFTER)).toBeUndefined();
  });
  it('control: the best reply is a quiet move, no check — not said', () => {
    expect(run(BEFORE, [line(1, 369, ['g2g3', 'f7f5'])])).toBeUndefined();
  });
  it('control: the engine\u2019s own move takes a pawn as well — which capture, not whether: not said', () => {
    expect(run([line(1, 279, ['c2f2', 'g2f2']), line(2, 364, ['c2a2', 'f4e6'])], AFTER)).toBeUndefined();
  });
  it('control: only one piece near their king — no attack to speak of, not said', () => {
    // The same grab with White's rooks far away (a1 and b1): the knight alone is near the king.
    const fen = '5k2/p1p2r2/3p3p/2pP4/5N2/8/P1r2PK1/RR6 b - - 0 36';
    const m = habitMoments({ fenBefore: fen, san: 'Rxa2', history: [], student: 'w', before: [line(1, 279, ['f7f5']), line(2, 364, ['c2a2'])], after: [line(1, 369, ['f4e6', 'f8e8'])], every: null, clock: null }).find((x) => x.kind === 'grab-lets-attack');
    expect(m).toBeUndefined();
  });
  it('control: the student is not clearly better after it — not said', () => {
    expect(run([line(1, -60, ['f7f5']), line(2, 30, ['c2a2'])], [line(1, 30, ['f4e6', 'f8e8'])])).toBeUndefined();
  });
});
