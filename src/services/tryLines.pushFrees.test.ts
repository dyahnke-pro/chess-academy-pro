// Mirror build 7, -FRuDd_oXz4 #243: …f5 gives the knight on h8 the square f7.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const read = (moves: string[], evaluation: number) => ({ evaluation, mate: null, moves, earlier: null });
const said = (fen: string, reads: ReturnType<typeof read>[], uci: string) => tryLines({ fen, reads, rating: DEFAULT_STUDENT_RATING, played: null }).filter((t) => t.uci === uci).map((t) => renderTryLine(t, 'w', 'k'));
// Inside his line (…Nh8 f3): Black to move. The bench's depth-20 lines.
const FEN = 'r1b2rkn/p1p1qppp/1p1p4/2nPp2P/2P1P3/3BBPP1/P1P4K/R2Q1RN1 b - - 0 17';
const READS = [read(['f7f5', 'e4f5', 'c8f5', 'd1d2', 'e7d7', 'd3f5', 'f8f5', 'g3g4'], -18), read(['f7f6', 'h2g2', 'g7g6', 'h5g6', 'h7g6'], 0), read(['c5d3', 'c2d3', 'f7f5', 'e4f5'], 19)];

describe('push-frees', () => {
  it('the row board: after …f5 the knight on h8 has f7', () => {
    expect(said(FEN, READS, 'f7f5')).toContain('After …f5, the pawn has left f7, so their knight on h8 can use that square.');
  });
  it('control: the knight is on g6 with moves of its own — not said for it', () => {
    const fen = 'r1b2rk1/p1p1qppp/1p1p2n1/2nPp2P/2P1P3/3BBPP1/P1P4K/R2Q1RN1 b - - 0 17';
    expect(said(fen, READS, 'f7f5').some((x) => x?.includes('has left f7'))).toBe(false);
  });
});
