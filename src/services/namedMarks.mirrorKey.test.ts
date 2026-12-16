import { describe, it, expect } from 'vitest';
import { namedMarks } from './learnBoardTeaching';
import { ruledOutSans, extractMentionedSans } from './arrowEngine';

// Review marks with the mirror key on (locked game -FRuDd_oXz4, 2026-12-16):
// each move the words name is read on the board it is played on. Boards and
// sentences are the walk's own.
const pairs = (cs: ReadonlyArray<{ from: string; to: string }>): string[] => cs.map((c) => `${c.from}${c.to}`);
const B13 = 'r1bqk2r/ppp1nppp/3p1n2/3Pp3/1b2P3/2NB1N2/PPP2PPP/R1BQK2R w KQkq - 0 7';
const A13 = 'r1bqk2r/ppp1nppp/3p1n2/3Pp3/1b2P3/2NB1N2/PPP2PPP/R1BQ1RK1 b kq - 1 7';
const B25 = 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBN1P/P1P2PPK/R2Q1R2 w - - 4 13';
const A25 = 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 b - - 0 13';
const B32 = 'r1b2rk1/p1p1qppp/1p1p2n1/2nPp2P/2P1P3/3BB1P1/P1P2P1K/R2Q1RN1 b - - 0 16';
const A32 = 'r1b2rk1/p1p1qppp/1p1p4/2nPp2P/2P1Pn2/3BB1P1/P1P2P1K/R2Q1RN1 w - - 1 17';
const B73 = '5k2/p1p2r2/3p3p/2pP4/5NR1/8/r4PK1/4R3 w - - 0 37';
const A73 = '5k2/p1p2r2/3pN2p/2pP4/6R1/8/r4PK1/4R3 b - - 1 37';
const B84 = '5R2/p1p5/3pR2p/2pP2k1/8/8/r4PK1/8 b - - 5 42';
const A84 = '5R2/p1p5/3pR2p/2pP2k1/8/8/4rPK1/8 w - - 6 43';

describe('namedMarks — the reply the words name is played after the move it answers', () => {
  it('"…Ke7 runs into Ng5+" is one line: the knight check comes after the king move', () => {
    const m = namedMarks('…Ke7 runs into Ng5+: a discovered check from your rook on e1.', A73, 'w', B73);
    expect(m.lines.map((l) => pairs(l.plies))).toEqual([['f8e7', 'e6g5']]);
    expect(pairs(m.onScreen)).toEqual([]);
  });
  it('"…Kh4 is met by Re4#" is drawn as a line, never Re4 on the board shown', () => {
    const m = namedMarks('The king cannot run: …Kh4 is met by Re4#.', A84, 'w', B84);
    expect(m.lines.map((l) => pairs(l.plies))).toEqual([['g5h4', 'e6e4']]);
    expect(pairs(m.onScreen)).toEqual([]);
  });
  it('"If …Nf6, … you have time for Qe2": Qe2 is played after …Nf6', () => {
    const m = namedMarks('If …Nf6, it hits your d-pawn and your pawn on e4 but threatens nothing serious, so you have time for Qe2.', A25, 'w', B25);
    expect(m.lines.map((l) => pairs(l.plies))).toEqual([['h5f6', 'd1e2']]);
  });
  it('a move no board here can play is the reply on the board the last move reached', () => {
    const m = namedMarks('…Qh4+ looks dangerous, but gxh4 just takes the queen.', A32, 'w', B32);
    expect(m.lines.map((l) => pairs(l.plies))).toEqual([['e7h4', 'g3h4']]);
  });
  it('control: a move across an "or" is not chained', () => {
    const m = namedMarks('…Nf4 and …Nxd3 both hold here.', A32, 'w', B32);
    expect(m.lines).toEqual([]);
  });
  it('the move just played, named, is the board\'s own — never the other side\'s castling', () => {
    const m = namedMarks('Castling is the natural move here: O-O gets your king safe.', A13, 'w', B13);
    expect(pairs(m.onScreen)).toEqual([]);
    expect(m.lines).toEqual([]);
  });
  it('two squares that are a sentence\'s subject are squares, not a pawn move', () => {
    expect(extractMentionedSans('Their b-pawn has left b7, so a6 and c6 are light-square holes.')).toEqual([]);
    expect(extractMentionedSans('f6 is the better move.')).toEqual(['f6']);
  });
});

describe('ruledOutSans — a refutation after "doesn\'t work:" is not the refuted line', () => {
  it('the line that punishes the try is not ruled out', () => {
    expect([...ruledOutSans('…Kh7 looked natural for them, but it doesn\'t work: you play Rg5+ and Qxf8+ two moves later.')]).toEqual([]);
  });
  it('control: a line that restates the failing move is ruled out', () => {
    expect([...ruledOutSans('h4 didn\'t work: h4, hxg5 and hxg5 — you lose a piece.')].sort()).toEqual(['h4', 'hxg5']);
  });
});

describe('extractMentionedSans — a pawn move after "then" that does something', () => {
  it('"then a3 takes b4 from their bishop" names the pawn move', () => {
    expect(extractMentionedSans('h3 takes g4 from their bishop, then a3 takes b4 from their bishop.')).toEqual(['h3', 'a3']);
  });
  it('control: a route square after "then" is a square', () => {
    expect(extractMentionedSans('The knight goes via c4, then d2.')).toEqual([]);
  });
});
