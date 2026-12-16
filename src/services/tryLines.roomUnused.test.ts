// Mirror build 8 (-FRuDd_oXz4) #51: …Nh5 takes the knight off f6, so the f-pawn could go to f5 and hit e4 —
// but the engine's own line never pushes it: after …Nh5 g3 the knight is straight back on f6.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

type L = { moves: string[]; cp: number };
const said = (fen: string, lines: L[]): string[] =>
  tryLines({ fen, reads: lines.map((l) => ({ evaluation: l.cp, mate: null, moves: l.moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

const FEN = 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PPK/R2Q1R2 b - - 3 12';
const BEST: L = { moves: ['f6d7', 'a1b1', 'd7c5', 'f3g1', 'f7f5', 'e4f5', 'c8f5', 'd3f5', 'f8f5', 'g1e2'], cp: -25 };

describe('the room made for …f5 and not used (#51)', () => {
  it('…Nh5 g3 …Nf6: the knight goes straight back and …f5 never comes', () => {
    expect(said(FEN, [BEST, { moves: ['f6h5', 'g2g3', 'h5f6', 'f3g1', 'f6d7', 'g1e2'], cp: 10 }]))
      .toContain('…Nh5 makes room for …f5, which would hit your pawn on e4, but the engine\'s line never plays it: after …Nh5 g3 …Nf6 the knight is straight back on f6.');
  });
  it('not said when the line does push the pawn (…Nh5 g3 …f5)', () => {
    expect(said(FEN, [BEST, { moves: ['f6h5', 'g2g3', 'f7f5', 'e4f5', 'h5f6'], cp: 10 }]).some((x) => /makes room for/.test(x))).toBe(false);
  });
  it('not said when the knight does not come back (…Nd7 heads on to c5)', () => {
    expect(said(FEN, [BEST]).some((x) => /makes room for/.test(x))).toBe(false);
  });
});
