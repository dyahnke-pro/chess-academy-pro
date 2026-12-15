// A pawn that takes back and hits a piece as it does (mirror -FRuDd_oXz4 #256):
// 17.gxf4 …exf4, and the pawn on f4 hits the bishop on e3.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: string[][]): string[] =>
  tryLines({ fen, reads: lines.map((moves, i) => ({ evaluation: -18 - i, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

describe('the recapture that hits a piece', () => {
  const FEN = 'r1b2rk1/p1p1qppp/1p1p4/2nPp2P/2P1Pn2/3BB1P1/P1P2P1K/R2Q1RN1 w - - 1 17';
  it('gxf4 …exf4 hits the bishop on e3', () => {
    const t = said(FEN, [['e3c5', 'f4d3', 'c5d6', 'c7d6', 'c2d3'], ['g3f4', 'e5f4', 'e3c5', 'e7h4', 'h2g2', 'b6c5']]);
    expect(t).toContain('If gxf4, …exf4 takes back and hits your bishop on e3 as it does.');
  });
  it('a recapture that hits nothing says nothing of the kind', () => {
    // the same board without the bishop on e3 (it stands on d2)
    const t = said('r1b2rk1/p1p1qppp/1p1p4/2nPp2P/2P1Pn2/3B2P1/P1PB1P1K/R2Q1RN1 w - - 1 17', [['d2b4', 'f4d3', 'c2d3'], ['g3f4', 'e5f4', 'd2b4', 'e7h4', 'h2g2']]);
    expect(t.some((x) => /takes back and hits/.test(x))).toBe(false);
  });
});
