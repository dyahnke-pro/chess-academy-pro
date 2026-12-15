// Mirror -FRuDd_oXz4, list 3 (line ideas and lessons the try computer reads off the engine's line):
// step the rook aside then run (#313), a block that frees a square (#306), a discovered check met by the
// attacked piece (#355), the piece at the back of a discovered check (#179), a capture that opens a line (#74).
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

describe('step the rook aside, then run with the king', () => {
  const FEN = 'r1b1r1k1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 w - - 2 21';
  const READS: Array<[number, string[]]> = [
    [44, ['f1b1', 'e8e5', 'g2f1', 'e5g5', 'e4e5', 'h4h2', 'e5e6', 'h2g1']],
    [36, ['d3e2', 'a8b8']],
    [-65, ['f1c1', 'e8e5', 'g2f1', 'e5g5', 'e4e5', 'c8g4', 'f3f4', 'a8e8']],
  ];
  it('Rfc1 …Re5 Kf1: the rook leaves f1 for the king', () => {
    const t = said(FEN, READS);
    expect(t).toContain('Rfc1 steps the rook off f1 so that your king can run there: after …Re5, Kf1 takes it, away from their bishop on c8 and their queen on h4. The rook steps aside first, then the king goes.');
  });
  it('a rook move the king does not follow says nothing of the kind', () => {
    const t = said(FEN, [[44, ['f1b1', 'e8e5', 'd3e2', 'e5g5', 'g2h2']], [36, ['d3e2', 'a8b8']], [-65, ['f1c1', 'e8e5', 'a2a3', 'e5g5', 'g2h2']]]);
    expect(t.some((x) => /so that your king can run there/.test(x))).toBe(false);
  });
});

describe('a block that frees a square for the king', () => {
  // the line board of #306 (…Qh1+, king on f1, knight on e2) with a second legal answer (a rook that can also block)
  it('Ng1 blocks the check and frees e2', () => {
    const t = said('r5k1/p1p2ppp/3p4/2pPP1rP/2P2Q2/3B2R1/P1P1NP2/R4K1q w - - 1 26', [[-60, ['e2g1', 'd6e5', 'f4e3']], [-900, ['g3g1', 'g5g1']]]);
    expect(t).toContain('Ng1 blocks the check and frees e2 for your king, which had no square to go to.');
    expect(t.some((x) => /^Rg1 .*frees/.test(x))).toBe(false);
  });
  it('a block that leaves the square attacked says nothing', () => {
    // the same board with their rook on e8, which covers e2 once the knight has left
    const t = said('4r1k1/p1p2ppp/3p4/2pP2rP/2P2Q2/3B2R1/P1P1NP2/R4K1q w - - 1 26', [[-60, ['e2g1', 'd6e5']], [-900, ['g3g1', 'g5g1']]]);
    expect(t.some((x) => /frees e2/.test(x))).toBe(false);
  });
});

describe('a discovered check met by the attacked piece', () => {
  const FEN = '4k3/p1p2r2/3pN2p/2pP4/6R1/8/r4PK1/4R3 w - - 2 38';
  it('Ng5+ …Re7: the rook blocks', () => {
    const t = said(FEN, [[318, ['e6c5', 'e8f8', 'c5e6', 'f8e8']], [224, ['e6g5', 'f7e7', 'g5e4', 'a2d2']], [143, ['g4g8', 'e8d7', 'g8d8', 'd7e7']]]);
    expect(t).toContain('Ng5+ uncovers a check from your rook on e1 and hits their rook on f7, but the rook is not lost: …Re7 puts the attacked rook itself in the way of the check.');
  });
  it('a king step out of the check is no block', () => {
    const t = said(FEN, [[318, ['e6c5', 'e8f8', 'c5e6', 'f8e8']], [224, ['e6g5', 'e8d7', 'g5f7']], [143, ['g4g8', 'e8d7']]]);
    expect(t.some((x) => /in the way of the check/.test(x))).toBe(false);
  });
});

describe('the piece at the back of a discovered check', () => {
  const FEN = 'rnbqkr2/pp1p1pQp/4p3/4P3/1b1N4/2n5/PPP2PPP/R1B1KB1R w KQq - 2 9';
  it('a3 …Nb5+ axb4', () => {
    const t = said(FEN, [[143, ['a2a3', 'c3b5', 'a3b4', 'b5d4', 'c1g5']], [20, ['c1d2', 'c3e4']], [-30, ['f1d3', 'c3d5']]]);
    expect(t).toContain('a3 goes after the piece at the back: their bishop on b4 is the one that gives the check when the knight on c3 moves. …Nb5+ does uncover that check, but axb4 then takes the checking bishop.');
  });
  it('a pawn that hits a bishop with no piece in front of it says nothing of the kind', () => {
    const t = said('rnbqkr2/pp1p1pQp/4p3/4P3/1b1N4/8/PPP2PPP/R1B1KB1R w KQq - 2 9'.replace('KQq - 2 9', 'KQq - 2 9'), [[143, ['c2c3', 'b4e7', 'c1h6']], [20, ['c1d2', 'b4d2']]]);
    expect(t.some((x) => /piece at the back/.test(x))).toBe(false);
  });
});

describe('a capture that opens the line', () => {
  const FEN = 'r1b2rk1/p1pnqppp/1p1p2n1/3P4/2P1PP2/3BB2P/P1P4K/R2Q1RN1 b - - 0 16';
  it('…f5 exf5 …Qxe3', () => {
    const t = said(FEN, [[-10, ['f7f5', 'e4f5', 'e7e3', 'f5g6', 'h7g6', 'f1f3']], [5, ['d7c5', 'e3c5']], [30, ['a7a5', 'g1f3']]]);
    expect(t).toContain('If …f5, exf5 opens the e-file: their queen on e7 was lined up on your bishop on e3 behind the pawn, and …Qxe3 takes it.');
  });
  it('a recapture on the same square is not an opened line', () => {
    const t = said(FEN, [[-10, ['f7f5', 'e4f5', 'f8f5', 'd3f5']], [5, ['d7c5', 'e3c5']], [30, ['a7a5', 'g1f3']]]);
    expect(t.some((x) => /opens the e-file/.test(x))).toBe(false);
  });
});

describe('a knight one jump from a hole deep in their camp', () => {
  const READS: Array<[number, string[]]> = [[181, ['f3g5', 'h5f6', 'e4f5', 'e5e4']], [121, ['e4f5', 'c8f5', 'f3g5']], [18, ['e3g5', 'e7f7']]];
  it('after …f5, Ng5 heads for e6', () => {
    const t = said('r1b2rk1/p1p1q1pp/1p1p2n1/3Ppp1n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 w - - 0 14', READS);
    expect(t).toContain('Ng5 heads for e6: no pawn of theirs can ever cover that square, deep in their camp, a pawn of yours backs it, and from g5 the knight is one jump away. For now their bishop on c8 watches e6.');
  });
  it('with their pawn still on f7, e6 is no hole and nothing is said', () => {
    const t = said('r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 w - - 0 14', [[50, ['f3g5', 'h5f6']], [40, ['d1d2', 'h5f6']], [18, ['e3g5', 'e7e8']]]);
    expect(t.some((x) => /heads for e6/.test(x))).toBe(false);
  });
});
