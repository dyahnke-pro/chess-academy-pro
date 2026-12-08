// whyNotMove kick: a tempo a move later needs a second read that plays the
// same moves (2Mys0GRUgM4 11.Nxb5: the depth-12 line …Be6 Kb1 …a6 said "they
// gain a tempo"; at depth 18 White answers …Be6 with Qxd6 — false).
import { describe, it, expect } from 'vitest';
import { whyNotMove } from './whyNotMove';
import type { WeighRead } from './weighedMoves';

const FEN = 'r2q1rk1/p2b1pbp/2np1np1/1p2p3/2P1P3/2N1BP2/PP1Q2PP/2KR1BNR w - - 0 11';
const r = (evaluation: number, moves: string, earlier?: string): WeighRead => ({ evaluation, mate: null, moves: moves.split(' '), ...(earlier ? { earlier: earlier.split(' ') } : {}) });
const NXB5 = 'c3b5 d7e6 c1b1 a7a6 b5c3 a8b8 c3d5';
const reads = (earlier?: string): WeighRead[] => [
  r(114, 'd2d6 d8a5 c4b5 c6d4 d6a6'), r(107, 'c4b5 c6d4 g1e2 d4b5 c3b5'), r(105, NXB5, earlier), r(57, 'c1b1 c6d4 g1e2 b5b4 c3d5'),
];
const kickOnNxb5 = (rs: WeighRead[]): boolean => whyNotMove({ fen: FEN, student: 'w', rating: 1500, reads: rs, played: null, priorMove: null })
  .some((w) => w.san === 'Nxb5' && (w as { reason?: { kind?: string } }).reason?.kind === 'kick');

describe('kick a move later', () => {
  it('one read only: no tempo claim on Nxb5', () => {
    expect(kickOnNxb5(reads())).toBe(false);
  });
  it('a second read playing the same four moves vouches for it', () => {
    expect(kickOnNxb5(reads(NXB5))).toBe(true);
  });
});
