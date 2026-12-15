// A piece won is not "taken straight back" by a move of the line itself that
// only picks up a pawn (mirror -FRuDd_oXz4 #80: …Nxh4 gxh4 …Qxh4+).
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<{ moves: string[]; evaluation: number }>): string[] =>
  tryLines({ fen, reads: lines.map((l) => ({ ...l, mate: null, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

describe('a sacrifice that does not come back', () => {
  const FEN = 'r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P2P/3BB1P1/P1P2P1K/R2Q1RN1 b - - 0 15';
  const reads = [
    { moves: ['d7c5', 'e3c5', 'b6c5', 'd1h5'], evaluation: -49 },
    { moves: ['g6f4', 'a2a4', 'f4d3', 'c2d3'], evaluation: -48 },
    { moves: ['h7h6', 'h2g2', 'e7e8', 'g1e2'], evaluation: -33 },
    { moves: ['g6h4', 'g3h4', 'e7h4', 'g1h3', 'd7c5', 'd1f3', 'f7f5', 'f3g3'], evaluation: 130 },
  ];
  it('…Nxh4 gxh4: the knight is won, said with the count', () => {
    expect(said(FEN, reads)).toContain('If …Nxh4 gxh4, you win their knight on h4 and come out a pawn up.');
  });
  it('a pawn that is simply taken back is still no win (the rule it refines)', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d4: …exd4 takes a pawn and Nxd4 can take it straight back
    const t = said('r1bqkb1r/pppp1ppp/2n2n2/4p3/2BPP3/5N2/PPP2PPP/RNBQK2R b KQkq - 0 4', [
      { moves: ['e5d4', 'e1g1', 'f6e4', 'f1e1'], evaluation: 10 },
      { moves: ['f6e4', 'd4e5', 'd7d5', 'c4b5'], evaluation: 30 },
    ]);
    expect(t.some((x) => /wins your pawn on d4/.test(x))).toBe(false);
  });
});
