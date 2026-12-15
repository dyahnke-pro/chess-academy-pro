// Mirror build 5, boards inside his side lines (-FRuDd_oXz4): #300 every way to take the checking bishop loses
// the queen; #256 a pawn capture that hits a piece as it lands; #183 "gets enough for it" only when it is true.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

type L = { moves: string[]; cp: number | null; mate?: number | null };
const said = (fen: string, lines: L[]): string[] =>
  tryLines({ fen, reads: lines.map((l) => ({ evaluation: l.cp ?? 0, mate: l.mate ?? null, moves: l.moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

describe('every way to take the checking piece loses the same piece (#300)', () => {
  // 20…Re8 21.Rfe1 Re5 22.Kf1 Rg5 23.e5 Bg4 24.Qxf4 Be2+: the bishop uncovers their queen against yours.
  const FEN = 'r5k1/p1p2ppp/3p4/2pPP1rP/2P2Q1q/3B4/P1P1bP2/R3RKN1 w - - 1 25';
  const LINES: L[] = [
    { moves: ['e1e2', 'h4f4', 'e2e4', 'f4h2', 'g1f3', 'h2h1', 'f1e2', 'h1h5', 'e5d6'], cp: -510 },
    { moves: ['f1e2', 'h4f4', 'g1f3', 'g5h5', 'e1h1', 'h5e5', 'f3e5', 'f4e5', 'e2f3'], cp: -527 },
    { moves: ['d3e2', 'h4f4', 'g1f3', 'g5h5', 'e5e6', 'f7e6', 'd5e6', 'a8f8', 'e1b1'], cp: -586 },
    { moves: ['g1e2', 'h4h3'], cp: null, mate: -1 },
  ];
  it('the three captures that leave the queen bare are said as one, with the capture that guards it', () => {
    const t = said(FEN, LINES);
    expect(t).toContain('Take their bishop on e2 with the bishop, the rook or the king and …Qxf4 wins your queen on f4 each time: once the bishop is taken, nothing of yours guards the queen. Nxe2 is the one capture that keeps the queen guarded, and the engine has it running into mate.');
  });
  it('the queen given up is not "enough for it" when you stay lost', () => {
    const t = said(FEN, LINES);
    expect(t.some((x) => /enough for it/.test(x))).toBe(false);
    expect(t.some((x) => /^If Rxe2 …Qxf4.* Rxe2 is still the best you have: the engine rates no other move better\.$/.test(x))).toBe(true);
  });
  it('not said when the rook stands on c1: the king has e1 and only one capture is read as losing the queen', () => {
    // the same board with the rook on c1 (his Rfc1 line): Nxe2 is the move, and the other captures still drop the
    // queen — but with ONE losing capture read, nothing is claimed about "each time".
    const t = said('r5k1/p1p2ppp/3p4/2pPP1rP/2P2Q1q/3B4/P1P1bP2/R1R2KN1 w - - 1 25', [
      { moves: ['g1e2', 'h4h1', 'e2g1', 'h1h3', 'f1e1'], cp: 150 },
      { moves: ['d3e2', 'h4f4', 'g1f3', 'g5h5'], cp: -580 },
    ]);
    expect(t.some((x) => /each time/.test(x))).toBe(false);
  });
});

describe('a pawn capture that hits a piece as it lands (#256)', () => {
  // 18.f4 exf4 gxf4? no: 18.gxf4 Qh4+ 19.Kg2, and …exf4 takes the pawn with a hit on the bishop.
  const FEN = 'r1b2rk1/p1p2ppp/1p1p4/2nPp2P/2P1PP1q/3BB3/P1P2PK1/R2Q1RN1 b - - 2 18';
  it('…exf4 takes the pawn and hits the bishop on e3', () => {
    const t = said(FEN, [
      { moves: ['e5f4', 'e3c5', 'h4g5', 'g2h2', 'c8g4', 'f2f3', 'g5h4', 'h2g2', 'g4h3'], cp: -3 },
      { moves: ['c5d3', 'c2d3', 'e5f4', 'e3d2', 'c8g4', 'f2f3', 'g4h3', 'g1h3', 'h4g3'], cp: 0 },
      { moves: ['f7f5', 'e3c5', 'f5e4', 'd3e4', 'f8f4', 'f2f3', 'b6c5', 'd1e1', 'h4h5'], cp: 59 },
    ]);
    expect(t).toContain('…exf4 takes your pawn on f4 and hits your bishop on e3.');
  });
  it('not said when the bishop is not next to the pawn (bishop on d2)', () => {
    const t = said('r1b2rk1/p1p2ppp/1p1p4/2nPp2P/2P1PP1q/3B4/P1PB1PK1/R2Q1RN1 b - - 2 18', [
      { moves: ['e5f4', 'g1f3', 'h4g4', 'g2h2'], cp: -3 },
      { moves: ['c5d3', 'c2d3', 'e5f4'], cp: 0 },
    ]);
    expect(t.some((x) => /takes your pawn on f4 and hits/.test(x))).toBe(false);
  });
});

describe('"gets enough for it" is said only when the mover is not left clearly worse (#183)', () => {
  const FEN = 'rnb1kr2/pp1pqpQp/4p2B/b3P3/8/PNn5/1PP2PPP/R3KB1R b KQq - 4 11';
  it('…Bc7 loses the knight and they stay clearly worse: it is their best, not compensation', () => {
    const t = said(FEN, [
      { moves: ['a5c7', 'b2c3', 'b8c6', 'f2f4', 'd7d6', 'e1c1', 'd6e5', 'f1b5', 'f7f6'], cp: 226 },
      { moves: ['a5d8', 'b2c3', 'f7f6', 'g7g4', 'f6e5', 'f1d3', 'f8h8'], cp: 296 },
      { moves: ['b8c6', 'b3a5', 'c6a5', 'b2c3', 'b7b6', 'f1d3', 'c8b7', 'g7f8', 'e7f8'], cp: 314 },
    ]);
    expect(t.some((x) => /enough for it/.test(x))).toBe(false);
    expect(t.some((x) => /bxc3.*their knight on c3.*…Bc7 is still the best they have: the engine rates no other move better\.$/.test(x))).toBe(true);
  });
  it('control: the same line with the engine level keeps "they get enough for it"', () => {
    const t = said(FEN, [
      { moves: ['a5c7', 'b2c3', 'b8c6', 'f2f4', 'd7d6', 'e1c1', 'd6e5', 'f1b5', 'f7f6'], cp: 10 },
      { moves: ['a5d8', 'b2c3', 'f7f6', 'g7g4', 'f6e5', 'f1d3', 'f8h8'], cp: 296 },
    ]);
    expect(t.some((x) => /they get enough for it/.test(x))).toBe(true);
  });
});
