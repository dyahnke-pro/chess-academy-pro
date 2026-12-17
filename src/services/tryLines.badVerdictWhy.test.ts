// A bad try's verdict names the answer and the price, never a bare "the engine
// prefers X" (David 2026-12-15: "We cannot skip the why").
import '../test/trySecondReads';
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 13';
const reads = [
  { evaluation: 0, mate: null, moves: ['h5f6', 'f3g1', 'f6d7', 'd1h5', 'd7c5', 'e3c5', 'b6c5', 'f2f4'], earlier: null },
  { evaluation: 45, mate: null, moves: ['f8e8', 'f3d2', 'h5f6', 'd1f3', 'f6d7', 'a2a4', 'a7a5', 'f3g2'], earlier: null },
  { evaluation: 188, mate: null, moves: ['f7f5', 'f3g5', 'h5f6', 'e4f5', 'e5e4', 'f5g6', 'e4d3', 'g6h7'], earlier: null },
];

describe('the verdict on a bad try', () => {
  it('…f5 here: the answer Ng5 and the price are said', () => {
    const v = tryLines({ fen: FEN, reads, rating: 1200, played: null }).find((t) => t.uci === 'f7f5' && t.claim.kind === 'verdict');
    expect(v).toBeTruthy();
    const text = renderTryLine(v!, 'w', 'k');
    expect(text).toContain('…f5 is a real mistake: the engine prefers …Nf6.');
    expect(text).toContain('The answer is Ng5, and the engine rates …f5 about two pawns worse.');
  });
  it('a good try gets no answer clause', () => {
    const v = tryLines({ fen: FEN, reads, rating: 1200, played: null }).find((t) => t.uci === 'f8e8' && t.claim.kind === 'verdict');
    expect(v ? renderTryLine(v, 'w', 'k') : '').not.toContain('The answer is');
  });
});
