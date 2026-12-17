// The check that buys a tempo (358seoKegqA line board after …a4, king on e7):
// Rxb7+ (best, depth 12) comes with check, so Rxg7 lands before …Rxb3.
// With the king on e8 the same capture is no check and the read is silent.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const r = (moves: string, evaluation: number) => ({ evaluation, mate: null, moves: moves.split(' '), earlier: null });
const said = (fen: string, reads: ReturnType<typeof r>[]) => tryLines({ fen, reads, rating: DEFAULT_STUDENT_RATING, played: null })
  .filter((t) => t.claim.kind === 'check-tempo').map((t) => renderTryLine(t, 'w', 1));

describe('check-tempo', () => {
  it('Rxb7+ with the king on e7: Rxg7 takes g7 too before …Rxb3', () => {
    const fen = '8/1p2k1p1/1R5p/2P5/p5P1/rP4K1/7P/8 w - - 0 46';
    expect(said(fen, [
      r('b6b7 e7e6 b7g7 e6d5 g3h4 a3b3 g7a7 a4a3', 5),
      r('c5c6 b7c6 b6c6 a4b3 c6b6 e7d7 g3f4 d7c7', -267),
      r('b6d6 a3b3 g3f4 a4a3 d6d4 a3a2 d4a4 b3b4', -392),
    ])).toEqual(['Rxb7+ comes with check, so Rxg7 takes their pawn on g7 as well before …Rxb3 can come.']);
  });
  it('silent with the king on e8: Rxb7 is no check', () => {
    const fen = '4k3/1p4p1/1R5p/2P5/p5P1/rP4K1/7P/8 w - - 0 46';
    expect(said(fen, [
      r('b6b7 a3b3 g3f4 b3b4 f4e5 a4a3', 5),
      r('c5c6 b7c6 b6a6 a3b3 g3f4 b3b4', -239),
      r('b6e6 e8d7 e6g6 a3b3 g3f2 b3c3', -284),
    ])).toEqual([]);
  });
});
