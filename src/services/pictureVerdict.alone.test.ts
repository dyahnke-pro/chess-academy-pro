// THE DIRECT WAY WORKS ON THE SCORE, NOT ONLY ON MATERIAL (mirror -FRuDd_oXz4
// #113). After …f5 the capture exf5 is the engine's move by two pawns. At depth
// 12 its line won the exchange and the verdict said "the direct way works now:
// exf5"; at depth 20 the line wins no material and the verdict flipped to "hard
// to finish them off" — on a board where one direct move keeps a clear plus.
import { describe, it, expect } from 'vitest';
import { pictureVerdictOf } from './pictureVerdict';
import type { WeighRead } from './weighedMoves';

const read = (evaluation: number, moves: string): WeighRead => ({ evaluation, mate: null, moves: moves.split(' ') });
const FEN = 'r1b2rk1/p1p3pp/3p4/2pP1p1P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 w - - 0 21';
const D20 = [
  read(230, 'e4f5 c8f5 d3f5 f8f5 g1h3 f5h5 g2h2 h5f5 f1g1 a8e8 a1e1 e8e1'),
  read(16, 'e4e5 d6e5 f3h3 h4g5 g2h1 e5e4 a1e1 f4f3 g1f3 e4f3 f1g1 g5f6'),
  read(-106, 'f3e2 h4g5 g2h2 f5e4 d3e4 f4f3 e4f3 g5h4 h2g2 c8d7 f1e1 f8f5'),
  read(-235, 'g1e2 f5e4 f3e4 c8h3 g2g1 h4g5 e2g3 h3f5 e4g2 f5d3 c2d3 f4g3'),
];
const input = (reads: WeighRead[]) => ({ fen: FEN, student: 'w' as const, rating: 1500, reads, considered: null, tempting: [], standing: [], lines: reads.slice(0, 3) });

describe('a direct best move that stands alone on the score', () => {
  it('depth 20: exf5 wins no material in its line, and it is still the direct way that works', () => {
    const v = pictureVerdictOf(input(D20) as never)?.verdict;
    expect(v?.kind).toBe('works-now');
    expect(v?.text).toMatch(/^You're clearly better, and (the direct way works now: exf5|exf5 goes straight for it)\.$/);
  });
  it('control: another move within half a pawn of it — not "the direct way works" on the score', () => {
    const close = [D20[0], read(190, 'e4e5 d6e5 f3h3 h4g5 g2h1 e5e4'), D20[2], D20[3]];
    expect(pictureVerdictOf(input(close) as never)?.verdict.kind).not.toBe('works-now');
  });
  it('control: only level after the best move — the score alone proves nothing', () => {
    const level = [read(20, D20[0].moves.join(' ')), read(-180, D20[1].moves.join(' ')), D20[2], D20[3]];
    expect(pictureVerdictOf(input(level) as never)?.verdict.kind).not.toBe('works-now');
  });
});
