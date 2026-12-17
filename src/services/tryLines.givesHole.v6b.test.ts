// v6b #13 (Sicilian ply 10): …e5 gives up d5 for good, and the knight on c3
// can land there — the hole said on a try that costs.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = 'r1bqkb1r/pp1npppp/3p1n2/1Bp5/P3P3/2N2N2/1PPP1PPP/R1BQK2R b KQkq - 2 5';
const E6: [number, string[]] = [24, ['e7e6', 'a4a5', 'a7a6', 'b5e2', 'f8e7', 'd2d4']];
const G6: [number, string[]] = [26, ['g7g6', 'd2d4', 'c5d4', 'f3d4', 'a7a6', 'b5e2']];

describe('the hole a costly pawn try gives up', () => {
  it('…e5 gives up d5 to the knight on c3', () => {
    const t = said(FEN, [E6, G6, [56, ['e7e5', 'd2d3', 'f8e7', 'f3h4', 'a7a6', 'b5c4']]], 'b');
    expect(t).toContain('…e5 gives up d5 for good: no pawn of yours can ever cover it again, and their knight on c3 can land there.');
  });
  it('control: …e6 (the engine\'s move) gives up no square', () => {
    const t = said(FEN, [E6, G6, [56, ['e7e5', 'd2d3', 'f8e7', 'f3h4', 'a7a6', 'b5c4']]], 'b');
    expect(t.some((x) => /^…e6 gives up/.test(x))).toBe(false);
  });
});
