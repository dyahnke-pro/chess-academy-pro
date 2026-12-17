// v6b F26 (Sicilian line board, move 14): a grab whose piece the line takes
// later is not "safe" — the quiet cut came after …e5, the knight fell on d6.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = '3r1rk1/1bqnbppp/pp1ppn2/8/P1NQP3/2N4P/1PP2PP1/R1BR1BK1 w - - 4 14';
const BE3: [number, string[]] = [44, ['c1e3', 'e6e5', 'd4d3', 'f6e4', 'c3e4', 'd6d5', 'c4d2', 'd5e4']];
const NXD6: [number, string[]] = [-228, ['c4d6', 'e6e5', 'd4b4', 'd7b8', 'c1e3', 'd8d6', 'd1d6', 'c7d6', 'b4d6', 'e7d6', 'e3b6', 'f8c8']];

describe('a safe grab follows the grabber to the line end', () => {
  it('Nxd6 is not a safe grab when …Rxd6 takes the knight later', () => {
    expect(said(FEN, [BE3, NXD6], 'b').some((x) => /Nxd6 is a safe grab/.test(x))).toBe(false);
  });
});
