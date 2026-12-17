// v6b #184 (Sicilian ply 67): …Ne6 takes the knight off the guard of d7, and
// Rd7+ comes in behind the doubled rooks.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = 'b1r2n2/4kpp1/1p4p1/1Nb1p3/P3P1P1/2PR1P1P/8/3R1K2 b - - 4 34';
const G5: [number, string[]] = [-279, ['g6g5', 'f1g2', 'a8b7', 'g2g3']];

describe('the guard taken off an entry square', () => {
  it('…Ne6 lets Rd7+ in', () => {
    const t = said(FEN, [G5, [-136, ['f8e6', 'd3d7', 'e7f8', 'b5d6', 'c5d6', 'd1d6']]], 'b');
    expect(t).toContain('…Ne6 takes your knight off the guard of d7: Rd7+ comes in there with check, a move that loses material while the knight still guards d7.');
  });
  it('control: with one rook on the d-file, Rd7+ was safe anyway — nothing said', () => {
    const fen = 'b1r2n2/4kpp1/1p4p1/1Nb1p3/P3P1P1/2PR1P1P/8/5K2 b - - 4 34';
    const t = said(fen, [G5, [-100, ['f8e6', 'd3d7', 'e7f8', 'b5d6']]], 'b');
    expect(t.some((x) => /off the guard of d7/.test(x))).toBe(false);
  });
});
