// THE PRESSURE ON A PINNED PIECE (mirror -FRuDd_oXz4 #12). After Nxe5, the
// grab …Nxe4 also hits the knight on c3, which their bishop on b4 pins to the
// king: hit twice, guarded once by the b2 pawn, and it cannot step away.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

describe('a try that piles on a pinned piece', () => {
  it('…Nxe4 after Nxe5: the pinned knight on c3 is hit twice and guarded once', () => {
    const fen = 'r1bqk2r/ppppnppp/5n2/3PN3/1b2P3/2N5/PPP2PPP/R1BQKB1R b KQkq - 0 6';
    const t = said(fen, [
      [12, ['d7d6', 'f1b5', 'e8f8', 'e5f3', 'f6e4', 'e1g1', 'b4c3', 'b2c3']],
      [16, ['f6e4', 'd1d4', 'b4c3', 'b2c3', 'e4f6', 'd5d6', 'e7f5', 'd4f4']],
      [50, ['b4c3', 'b2c3', 'd7d6', 'f1b5', 'e8f8', 'e5f3', 'f6e4', 'c1b2']],
    ]);
    expect(t).toContain('…Nxe4 piles on your knight on c3: pinned to your king by their bishop on b4, it is now hit twice and guarded once.');
  });
  it('control: the knight on c3 guarded twice (queen on d2) — hit twice is not more than guarded', () => {
    const fen = 'r1bqk2r/ppppnppp/5n2/3PN3/1b2P3/2N5/PPPQ1PPP/R1B1KB1R b KQkq - 1 6';
    const t = said(fen, [
      [12, ['d7d6', 'e5f3', 'f6e4', 'd2d3']],
      [16, ['f6e4', 'd2d4', 'b4c3', 'b2c3', 'e4f6']],
      [50, ['e8g8', 'f1d3', 'd7d6', 'e5f3']],
    ]);
    expect(t.some((x) => /piles on/.test(x))).toBe(false);
  });
});

describe('the pinner itself is not piling on', () => {
  it('control: …Rg7 makes the pin on the rook on g4 — the pin, not a second hitter', () => {
    const fen = '5k2/p1p2r2/3p3p/2pP4/2P1rpR1/7N/P1P2PK1/7R b - - 2 34';
    const t = said(fen, [[-50, ['f7g7', 'g2f3', 'e4c4']], [0, ['f8e8', 'g4f4']], [20, ['e4e1', 'h1e1']]]);
    expect(t.some((x) => /piles on/.test(x))).toBe(false);
  });
});
