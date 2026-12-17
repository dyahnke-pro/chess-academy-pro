// danya v5b (358seoKegqA #321): after b4 …Ra4, bxa5 at once drops the rook on e4; Rf4+ moves it with check to a
// square the king guards, and bxa5 follows.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';
import { stemKeyOf } from '../utils/rotateStem';

const read = (moves: string[], evaluation: number) => ({ evaluation, mate: null, moves, earlier: null });
const said = (fen: string, reads: ReturnType<typeof read>[]) => tryLines({ fen, reads, rating: DEFAULT_STUDENT_RATING, played: null })
  .filter((t) => t.claim.kind === 'check-first').map((t) => renderTryLine(t, 'w', stemKeyOf(t.key)));
// The bench's depth-12 lines for the row board (White to move).
const FEN = '8/1p3kp1/7p/p1P5/rP2R1P1/6K1/7P/8 w - - 1 44';
const READS = [
  read(['e4f4', 'f7e7', 'b4a5', 'a4a5', 'f4b4', 'a5c5', 'b4b7', 'e7f6'], 0),
  read(['c5c6', 'b7c6', 'e4c4', 'a5b4', 'c4c6', 'a4a3'], -35),
  read(['e4e5', 'a5b4', 'e5e4', 'g7g5', 'h2h4', 'f7f6'], -64),
  read(['b4a5', 'a4e4', 'g3f2', 'e4b4', 'h2h3', 'f7f6'], -510),
];

describe('check-first', () => {
  it('the row board: Rf4+ moves the rook to f4, guarded by the king, then bxa5', () => {
    const out = said(FEN, READS);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/Rf4\+/);
    expect(out[0]).toMatch(/f4.*king on g3/);
    expect(out[0]).toMatch(/bxa5.*…Rxe4/);
  });
  it('control: the best line moves the rook off e4 without check (Re5) — no check-first', () => {
    const reads = [read(['e4e5', 'f7f6', 'b4a5', 'a4a5'], 0), READS[1], READS[2], READS[3]];
    expect(said(FEN, reads)).toEqual([]);
  });
});
