// Mirror build 7, -FRuDd_oXz4 #304: the queen check that is no longer mate.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

// Inside his line (…Re8 Rfc1 …Re5 Kf1 …Rg5 e5 …Bg4 Qxf4 …Be2+): White to move.
const FEN = 'r5k1/p1p2ppp/3p4/2pPP1rP/2P2Q1q/3B4/P1P1bP2/R1R2KN1 w - - 1 25';
const read = (moves: string[], evaluation: number) => ({ evaluation, mate: null, moves, earlier: null });
const said = (reads: ReturnType<typeof read>[], uci: string) => tryLines({ fen: FEN, reads, rating: DEFAULT_STUDENT_RATING, played: null })
  .filter((t) => t.uci === uci).map((t) => renderTryLine(t, 'w', 'k'));

describe('check-one-way-out', () => {
  // The bench's depth-20 read of the board.
  const REAL = [read(['g1e2', 'h4h1', 'e2g1', 'g5g1', 'f1e2', 'h1h5', 'e2d2'], 302), read(['f1e2', 'h4f4', 'g1f3', 'g5e5'], -544), read(['f1e1', 'h4f4', 'g1e2', 'g5e5'], -587)];
  it('the row board: after Nxe2 the queen check on h3 is not mate — the king has e1', () => {
    expect(said(REAL, 'g1e2')).toContain('After Nxe2, …Qh3+ is a check and not mate: your king on f1 still has e1.');
  });
  it('the engine\'s own reply is the check with one way out: said as enough', () => {
    const reads = [read(['g1e2', 'h4h3', 'f1e1', 'h3d3', 'c2d3'], 420), REAL[1], REAL[2]];
    expect(said(reads, 'g1e2')).toContain('If Nxe2, …Qh3+ looks like the end, but it is a check and not mate: your king on f1 has one square, e1, and that is enough.');
  });
  it('control: with the rook still on f1 the same check is mate — not said', () => {
    const fen = 'r5k1/p1p2ppp/3p4/2pPP1rP/2P2Q1q/3B4/P1P1bP2/R4RN1 w - - 1 25';
    const out = tryLines({ fen, reads: [read(['g1e2', 'h4h1', 'e2g1'], 300), read(['d3e2', 'h4f4'], -500), read(['a1e1', 'h4f4'], -700)], rating: DEFAULT_STUDENT_RATING, played: null })
      .filter((t) => t.uci === 'g1e2').map((t) => renderTryLine(t, 'w', 'k'));
    expect(out.some((x) => x?.includes('not mate'))).toBe(false);
  });
  it('control: the try loses by the engine\'s score — not said', () => {
    const reads = [read(['d3e2', 'h4f4'], 300), read(['g1e2', 'h4h3', 'f1e1', 'h3d3'], -420), read(['f1e1', 'h4f4'], -700)];
    expect(said(reads, 'g1e2').some((x) => x?.includes('not mate'))).toBe(false);
  });
});
