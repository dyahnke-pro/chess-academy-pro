import { describe, it, expect } from 'vitest';
import { namedMarks } from './learnBoardTeaching';
import { namedLineMarks } from './namedLineMarks';

// Boards from the locked Review game (-FRuDd_oXz4), the walk's own sentences.
const AFTER_D4 = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/3PP3/2N2N2/PPP2PPP/R1BQKB1R b KQkq - 0 4';
const BEFORE_D4 = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4';
const AFTER_NF3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
const BEFORE_NF3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
const AFTER_RG6 = '6k1/p1p2r2/3p2Rp/2pP3r/2P1Qppq/7N/P1P2P2/5K1R b - - 1 29';
const BEFORE_RG6 = '6k1/p1p2r2/3pR2p/2pP3r/2P1Qppq/7N/P1P2P2/5K1R w - - 0 29';
const AFTER_KH2 = 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PPK/R2Q1R2 b - - 3 12';
const BEFORE_KH2 = 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PP1/R2Q1RK1 w - - 2 12';
const pairs = (cs: ReadonlyArray<{ from: string; to: string }>): string[] => cs.map((c) => `${c.from}${c.to}`);

describe('namedMarks — every named move on the board it is played on', () => {
  it('a line through a check stays one line, each ply on its own board', () => {
    const m = namedMarks('If …Bb4 Nxe5 …Qe7 Qd3 …Bxc3+ Qxc3, you win back their bishop on c3.', AFTER_D4, 'w', BEFORE_D4);
    expect(m.lines).toHaveLength(1);
    expect(pairs(m.lines[0].plies)).toEqual(['f8b4', 'f3e5', 'd8e7', 'd1d3', 'b4c3', 'd3c3']);
    expect(m.lines[0].plies[5].fen).not.toBe(AFTER_D4);
    expect(m.onScreen).toEqual([]);
    // drawn ply by ply, never flattened onto the board on screen
    const drawn = namedLineMarks('If …Bb4 Nxe5 …Qe7 Qd3 …Bxc3+ Qxc3, you win back their bishop on c3.', AFTER_D4, BEFORE_D4, 'white');
    expect(drawn.arrows).toEqual([]);
    expect(drawn.lines[0].moves.map((x) => `${x.from}${x.to}`)).toEqual(['f8b4', 'f3e5', 'd8e7', 'd1d3', 'b4c3', 'd3c3']);
  });

  it('"then after …exd4, Nxd4" continues the line past a square the words name', () => {
    const m = namedMarks('Your plan in the best line: d4 strikes at their e-pawn and takes c5 from their bishop, then after …exd4, Nxd4 takes their d-pawn.', AFTER_NF3, 'w', BEFORE_NF3);
    expect(m.lines.map((l) => pairs(l.plies))).toEqual([['d2d4', 'e5d4', 'f3d4']]);
  });

  it('what one sentence rules out does not silence a line in another sentence', () => {
    const text = "…Kh8 doesn't work: you play Qe8+ and Qxf8+ a move later. After …Kh8 Qe8+ …Rf8 Qxf8+ …Kh7, the king is on h7.";
    const m = namedMarks(text, AFTER_RG6, 'w', BEFORE_RG6);
    expect(m.lines.map((l) => pairs(l.plies))).toContainEqual(['g8h8', 'e4e8', 'f7f8', 'e8f8', 'h8h7']);
    expect(m.lines.find((l) => l.said.startsWith('…Kh8 doesn'))).toBeUndefined();
  });

  it('control: alternatives joined by "or" are each a move on the board on screen, never a line', () => {
    const m = namedMarks('Kh2 was not a big decision: Nd2 or Re1 were about equally good.', AFTER_KH2, 'w', BEFORE_KH2);
    expect(m.lines).toEqual([]);
    expect(pairs(m.onScreen)).toEqual(['f3d2', 'f1e1']);
    expect(m.onScreen.every((c) => c.fen === BEFORE_KH2 || c.fen?.split(' ')[0] === AFTER_KH2.split(' ')[0])).toBe(true);
  });
});
