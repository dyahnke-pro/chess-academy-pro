// Mirror build 15, 6si_sctYAS0 #149: Ne4 holds c3, and the other knight can
// drop to d2 for c4 — which cannot run, so there is no hurry.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = '3rkb1r/p4ppp/2n1p3/1q1nP3/2pP4/2P2N2/3NQPPP/R1B2RK1 w k - 5 16';
const R = (moves: string[], evaluation: number) => ({ moves, evaluation, mate: null });
// The stored read of the board (bench r1), White's view.
const READS = [
  R(['d2e4', 'd8b8', 'f3g5', 'h7h6', 'e2h5', 'g7g6'], 263),
  R(['f3g5', 'f8e7', 'g5e4', 'e8g8', 'e2c4', 'b5c4'], 190),
  R(['d2b1', 'd8b8', 'f3g5', 'f8e7', 'g5e4', 'e8g8'], 101),
  R(['d2c4', 'd5c3', 'e2d3', 'c6d4', 'f3d4', 'd8d4'], 66),
];

describe('tryLines — two knights, two jobs', () => {
  it('Ne4: holds c3; the f3 knight can go to d2 and hit c4', () => {
    const t = tryLines({ fen: FEN, reads: READS, rating: 1500, played: 'Ne4' }).find((x) => x.claim.kind === 'knight-jobs');
    expect(t).toBeDefined();
    expect(renderTryLine(t!, 'w', 0)).toBe('Ne4 gives each knight a job: the one on e4 holds your pawn on c3, and your knight on f3 can go to d2, where it hits their pawn on c4. That pawn cannot advance and no pawn guards it, so there is no hurry to take it.');
  });
  it('control: Nb1 also guards c3 but costs over a pawn — no jobs claim', () => {
    expect(tryLines({ fen: FEN, reads: READS, rating: 1500, played: 'Nb1' }).some((x) => x.claim.kind === 'knight-jobs' && x.uci === 'd2b1')).toBe(false);
  });
});
