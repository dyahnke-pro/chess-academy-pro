// A pawn try that kicks their piece onto a better square is said as help to
// them (video 4 game 1: …b6 drives the knight on c5 to d3, where it eyes e5).
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'b', 1)).filter((x): x is string => !!x);

const FEN = 'rnbq2k1/ppp1prb1/6pp/2Np4/3P4/2P2N1P/PP3PP1/R1BQK2R b KQ - 1 10';
const QD6: [number, string[]] = [30, ['d8d6', 'c5d3', 'b8c6', 'e1g1', 'g6g5', 'f1e1', 'd6g6', 'f3e5']];
const NC6: [number, string[]] = [30, ['b8c6', 'c5d3', 'd8d6', 'e1g1', 'g6g5', 'f1e1', 'd6g6', 'f3e5']];
const QF8: [number, string[]] = [50, ['d8f8', 'c5d3', 'b8c6', 'd1e2', 'g6g5', 'h3h4', 'g5g4', 'f3h2']];
const B6 = ['b7b6', 'c5d3', 'b8c6', 'e1g1', 'g6g5', 'f1e1', 'c8f5', 'h3h4'];

describe('the try that drives their piece to a better square', () => {
  it('…b6 helps them: the knight goes to d3, eyeing the hole on e5', () => {
    expect(said(FEN, [QD6, NC6, QF8, [86, B6]])).toContain('…b6 helps them: it drives their knight to d3, where it eyes e5, a hole no pawn can cover.');
  });
  it('control: the same …b6 rated as good as the best drives it, with no "helps them"', () => {
    const t = said(FEN, [QD6, NC6, QF8, [35, B6]]);
    expect(t).toContain('…b6 drives their knight to d3, where it eyes e5, a hole no pawn can cover.');
    expect(t.some((x) => /helps them/.test(x))).toBe(false);
  });
});
