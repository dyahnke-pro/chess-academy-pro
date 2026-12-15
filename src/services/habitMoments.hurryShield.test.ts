// Mirror build 6, -FRuDd_oXz4 #332: low on the clock, the quick move with the
// attacked knight is the wrong one — it shields the rook behind it.
import { describe, it, expect } from 'vitest';
import { habitMoments, shieldTrap } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { GameClock } from './timeTroubleDetector';
import type { AnalysisLine } from '../types';

// The game board before White's move 27 (Re6 was played).
const FEN = '5rk1/p1p5/3p3p/2pP2pr/2P2p1q/5Q1N/P1P2P2/4RK1R w - - 0 27';
const clockAt = (whiteSec: number): GameClock => ({
  // ply index 52 is White's move 27: White's last clock sits at index 50, Black's at 51.
  clockRemainingMs: Array.from({ length: 52 }, (_, i) => (i % 2 === 0 ? whiteSec : 87) * 1000),
  timeControl: '600', whiteElo: 2062, blackElo: 2019, ply: 52,
});
// The engine's depth-20 read of the board (bench r3): no knight move among its lines.
const line = (rank: number, cp: number, moves: string[]): AnalysisLine => ({ rank, evaluation: cp, mate: null, moves });
const READ: AnalysisLine[] = [line(1, 469, ['e1e7', 'g5g4', 'f3e4', 'h5f5']), line(2, 459, ['e1e6', 'f8f7', 'e6e8', 'f7f8']), line(3, 420, ['f1e2', 'g5g4', 'e1g1', 'h5e5']), line(4, 310, ['f3d3', 'h4g4', 'f2f3', 'g4f5']), line(5, 180, ['f3e4', 'g8g7', 'f2f3', 'h4g3'])];
const run = (san: string, clock: GameClock | null, before: AnalysisLine[] = READ) =>
  habitMoments({ fenBefore: FEN, san, history: [], student: 'w', before, after: [], every: null, clock });

describe('hurry-shield — low clock, an attacked piece that shields a bigger one', () => {
  it('the board reader: the knight on h3 shields the rook on h1 from the queen on h4', () => {
    expect(shieldTrap(FEN, 'w')).toEqual({ shield: { square: 'h3', piece: 'n' }, by: { square: 'h4', piece: 'q' }, behind: { square: 'h1', piece: 'r' } });
  });
  it('says it on the row board with the clock low', () => {
    const m = run('Re6', clockAt(66)).find((x) => x.kind === 'hurry-shield');
    expect(m).toBeDefined();
    expect(renderHabitMoment(m!, 'Re6', 'k')).toBe('With 66 seconds left, the quick move here is the wrong one: your knight on h3 is hit by their queen on h4, but it is guarded, and it shields your rook on h1. Move the knight and their queen takes the rook.');
  });
  it('control: no engine read of the board — no verdict, not said', () => {
    expect(run('Re6', clockAt(66), []).some((x) => x.kind === 'hurry-shield')).toBe(false);
  });
  it('control: the engine has a move of that piece near the top — not said', () => {
    const withKnight = [READ[0], line(2, 440, ['h3g5', 'h4h1'])];
    expect(run('Re6', clockAt(66), withKnight).some((x) => x.kind === 'hurry-shield')).toBe(false);
  });
  it('control: plenty of time — not said', () => {
    expect(run('Re6', clockAt(400)).some((x) => x.kind === 'hurry-shield')).toBe(false);
  });
  it('control: no clock on the surface — not said', () => {
    expect(run('Re6', null).some((x) => x.kind === 'hurry-shield')).toBe(false);
  });
  it('control: the student moved the knight — that is the error computer\'s, not this lesson', () => {
    expect(run('Ng1', clockAt(66)).some((x) => x.kind === 'hurry-shield')).toBe(false);
  });
  it('control: the rook behind is guarded by the other rook — moving the knight loses nothing, no trap', () => {
    // The same board with the king on e2: the rook on e1 guards h1.
    const fen = '5rk1/p1p5/3p3p/2pP2pr/2P2p1q/5Q1N/P1P1KP2/4R2R w - - 0 27';
    expect(shieldTrap(fen, 'w')).toBeNull();
  });
  it('control: the piece behind is worth no more than the shield — no trap', () => {
    expect(shieldTrap('5rk1/p1p5/3p3p/2pP2pr/2P2p1q/5Q1N/P1P2P2/4RK1B w - - 0 27', 'w')).toBeNull();
  });
});
