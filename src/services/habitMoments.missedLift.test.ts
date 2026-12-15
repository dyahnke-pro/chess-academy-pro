// Mirror build 7, -FRuDd_oXz4 #266 (the rook lift they passed over) and
// #321 (the right break played too soon).
import { describe, it, expect } from 'vitest';
import { rookLift, habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

// The game board before Black's move 20 (…f5 was played).
const FEN = 'r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 b - - 1 20';
// The engine's depth-20 lines on it (bench r3), White's view.
const BEFORE: AnalysisLine[] = [
  { rank: 1, evaluation: 0, mate: null, moves: ['f8e8', 'd3e2', 'h4g5', 'g2h2', 'g5h4'] },
  { rank: 2, evaluation: 10, mate: null, moves: ['g7g5', 'd3e2', 'f7f5', 'e4e5', 'd6e5', 'f3h3'] },
  { rank: 3, evaluation: 24, mate: null, moves: ['c8d7', 'f1e1', 'a8e8', 'e4e5', 'd6e5'] },
];
const AFTER: AnalysisLine[] = [{ rank: 1, evaluation: 230, mate: null, moves: ['e4f5', 'c8f5', 'd3f5', 'f8f5', 'g1h3', 'f5h5'] }];
const run = (before: AnalysisLine[], san = 'f5', fen = FEN) => habitMoments({ fenBefore: fen, san, history: [], student: 'w', before, after: AFTER, every: null, clock: null });

describe('missed-lift', () => {
  it('the row board: …Re8 has the lift e8–e5–g5 with check', () => {
    expect(rookLift(FEN, 'f8e8')).toEqual({ from: 'e8', via: 'e5', to: 'g5', king: 'g2' });
    const m = run(BEFORE).find((x) => x.kind === 'missed-lift');
    expect(m).toBeDefined();
    if (!m) return;
    expect(renderHabitMoment(m, 'f5', 'k')).toBe('Their f5 passes over an attacking idea: …Re8. From e8 the rook can lift to e5 and swing across to g5, where it gives check to your king on g2. The engine rates …Re8 about two pawns better.');
  });
  it('control: the engine\'s best is not a rook move — not said', () => {
    expect(rookLift(FEN, 'c8d7')).toBeNull();
    expect(run([BEFORE[2], BEFORE[1]]).some((x) => x.kind === 'missed-lift')).toBe(false);
  });
  it('control: the rook move has no way across to the king (white king on b1) — not said', () => {
    expect(rookLift('r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2P2/RK3RN1 b - - 1 20', 'f8e8')).toBeNull();
  });
  it('control: the lift square is covered by a pawn (white pawn on f4 guards e5) — not said', () => {
    expect(rookLift('r1b2rk1/p1p2ppp/3p4/2pP3P/2P1PP1q/3B1Q2/P1P3K1/R4RN1 b - - 1 20', 'f8e8')).toBeNull();
  });
});

describe('break-too-soon', () => {
  it('the row board: …f5 comes after …g5 in a line the engine rates as good', () => {
    const m = run(BEFORE).find((x) => x.kind === 'break-too-soon');
    expect(m).toBeDefined();
    if (!m) return;
    expect(renderHabitMoment(m, 'f5', 'k')).toBe('Their f5 is the right break at the wrong moment: it does hit your pawn on e4, but the engine plays …g5 first and only then the same push. Played at once it costs about two pawns. A good idea still has to be timed.');
  });
  it('control: no kept line plays the push later — not said', () => {
    expect(run([BEFORE[0], BEFORE[2]]).some((x) => x.kind === 'break-too-soon')).toBe(false);
  });
  it('control: the line with the later push is rated clearly worse than the best — not said', () => {
    expect(run([BEFORE[0], { ...BEFORE[1], evaluation: 90 }]).some((x) => x.kind === 'break-too-soon')).toBe(false);
  });
});
