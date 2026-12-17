// The king that keeps theirs out (358seoKegqA, 47…): after Rd5 the engine's
// best is …Rc3 Kd6 (bench r4, depth 12); …Ke7, about as good, covers d6.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const FEN = '4k3/1p4p1/7p/p1PRK3/6P1/1P6/2r5/8 b - - 5 47';
const r = (moves: string, evaluation: number) => ({ evaluation, mate: null, moves: moves.split(' '), earlier: null });
const READS = [
  r('c2c3 e5d6 c3b3 d6c7 b3b5', -232),
  r('e8e7 g4g5 h6g5 e5e4 c2c3', -225),
  r('c2c1 e5d6 e8d8 d5d4 c1b1', -53),
  r('c2b2 d5d3 b2f2 b3b4 a5b4', -46),
];
const said = (reads: ReturnType<typeof r>[]) => tryLines({ fen: FEN, reads, rating: DEFAULT_STUDENT_RATING, played: null })
  .filter((t) => t.claim.kind === 'king-keeps-out').map((t) => renderTryLine(t, 'w', 1));

describe('king-keeps-out', () => {
  it('…Ke7 takes d6 from your king, where it steps after …Rc3', () => {
    expect(said(READS)).toContain('…Ke7 takes d6 from your king, the square it steps to after …Rc3.');
  });
  it('silent when the best line has no king step (…Rc3 g5)', () => {
    expect(said([r('c2c3 g4g5 h6g5 e5d4 c3b3', -232), ...READS.slice(1)])).toEqual([]);
  });
});
