// Mirror build 7, -FRuDd_oXz4 #246 (the break liquidates) and #356 (the king
// took the square its rook needed to block on).
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import type { AnalysisLine } from '../types';

const L = (evaluation: number, moves: string[], rank = 1): AnalysisLine => ({ rank, evaluation, mate: null, moves });

describe('liquidation', () => {
  // Inside his line (…Nh8 f3): Black to move, …f5.
  const FEN = 'r1b2rkn/p1p1qppp/1p1p4/2nPp2P/2P1P3/3BBPP1/P1P4K/R2Q1RN1 b - - 0 17';
  const run = (after: AnalysisLine[]) => habitMoments({ fenBefore: FEN, san: 'f5', history: [], student: 'w', before: [], after, every: null, clock: null }).find((x) => x.kind === 'liquidation');
  it('the row board: after …f5 the engine line is a run of trades and stays level', () => {
    const m = run([L(-20, ['e4f5', 'c8f5', 'd1e2', 'c5d3', 'c2d3', 'f5d7'])]);
    expect(m).toBeDefined();
    if (!m) return;
    expect(renderHabitMoment(m, 'f5', 'k')).toBe("Their f5 leads to a liquidation on and around f5: the engine's line is exf5 …Bxf5 Qe2 …Nxd3 cxd3. You give up a pawn and a bishop, they give up a pawn and a knight, and the game stays level. Before a pawn break, count what comes off.");
  });
  it('control: the line keeps the pieces on (two captures only) — not said', () => {
    expect(run([L(-20, ['e4f5', 'c8f5', 'd1e2', 'f5d7', 'g3g4', 'h7h6'])])).toBeUndefined();
  });
  it('control: the same trades but the score is not level — not said', () => {
    expect(run([L(-160, ['e4f5', 'c8f5', 'd1e2', 'c5d3', 'c2d3', 'f5d7'])])).toBeUndefined();
  });
});

describe('blocking-square-taken', () => {
  // The game board before Black's move 37 (…Ke7 was played).
  const FEN = '5k2/p1p2r2/3pN2p/2pP4/6R1/8/r4PK1/4R3 b - - 1 37';
  const BEST = L(355, ['f8e8', 'e6c5', 'e8f8', 'c5e6', 'f8e8', 'e6g5', 'f7e7', 'g5e4']);
  const PLAYED = L(557, ['f8e7', 'e6g5', 'e7f6', 'g5f7'], 2);
  const AFTER = [L(557, ['e6g5', 'e7f6', 'g5f7'])];
  const run = (before: AnalysisLine[], san = 'Ke7', after = AFTER) => habitMoments({ fenBefore: FEN, san, history: [], student: 'w', before, after, every: null, clock: null }).find((x) => x.kind === 'blocking-square-taken');
  it('the row board: …Ke7 takes e7, where …Re7 blocks in the engine line', () => {
    const m = run([BEST, PLAYED]);
    expect(m).toBeDefined();
    if (!m) return;
    expect(renderHabitMoment(m, 'Ke7', 'k')).toBe("Their Ke7 puts the king on the square another piece needed: in the engine's line the king goes …Ke8 and …Re7 later blocks a check on e7. Now Ng5+ comes with that square taken, and it costs about two pawns. When checks are coming, keep the blocking square free.");
  });
  it('control: the engine line never blocks on that square — not said', () => {
    expect(run([L(355, ['f8e8', 'e6c5', 'e8f8', 'c5e6', 'f8e8', 'e6g5', 'e8d7', 'g5f7']), PLAYED])).toBeUndefined();
  });
  it('control: the king step costs nothing — not said', () => {
    expect(run([L(540, ['f8e8', 'e6c5', 'e8f8', 'c5e6', 'f8e8', 'e6g5', 'f7e7', 'g5e4']), PLAYED])).toBeUndefined();
  });
});
