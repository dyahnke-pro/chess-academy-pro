// Builder 23 (video 1671V8LrEwk ply 21, mirror #99): after a3, …Bc5 and …Bd6
// both run into Nde4, which hits the bishop and uncovers the d1 queen onto d4.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r1bq1rk1/pppp1ppp/8/8/1bBn4/P1N5/1P1N1PPP/R2Q1RK1 b - - 0 11';
const r = (moves: string[], evaluation: number) => ({ evaluation, mate: null, moves, earlier: null });

describe('retreats that run into one reply', () => {
  it('…Bc5 and …Bd6 both run into Nde4', () => {
    const reads = [r(['b4c3', 'b2c3', 'd4e6'], -250), r(['b4e7', 'c3d5', 'd7d6'], -240), r(['b4c5', 'd2e4', 'd7d6', 'b2b4'], -200), r(['b4d6', 'd2e4', 'd4f5', 'd1f3'], -190)];
    const t = tryLines({ fen: FEN, reads, rating: 1500, played: null }).find((x) => x.claim.kind === 'retreats-into');
    expect(t && renderTryLine(t, 'b', 'k')).toBe('…Bc5 and …Bd6 both run into Nde4: it hits the bishop, and by moving it opens their queen on d1 onto your knight on d4.');
  });
});
