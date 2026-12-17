// v6b #178 (Sicilian ply 63): …g5 takes the square from the g4 pawn, so
// g4-g5 can no longer kick the knight on f6.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = 'b1r5/4kpp1/1p3np1/1Nb1p3/P3P1P1/2P2P1P/8/3RRK2 b - - 0 32';
const BB7: [number, string[]] = [-287, ['a8b7', 'd1a1', 'c8a8', 'b5c7', 'a8a5', 'e1d1', 'b7c6', 'f1g2']];
const G5: [number, string[]] = [-198, ['g6g5', 'd1a1', 'a8b7', 'a4a5', 'b7a6', 'e1b1', 'c8a8', 'c3c4']];

describe('the pawn try that stops a kick', () => {
  it('…g5 blocks g4, so g5 no longer kicks the f6 knight', () => {
    expect(said(FEN, [BB7, G5], 'b')).toContain('…g5 blocks their pawn on g4, so g5 can no longer kick your knight on f6.');
  });
  it('control: …Bb7 is no pawn move and stops nothing', () => {
    expect(said(FEN, [BB7, G5], 'b').some((x) => /^…Bb7 blocks/.test(x))).toBe(false);
  });
});
