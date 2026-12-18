// THE BOARD CAUSES ON DAVID'S OWN GAMES (step 1 of the why wiring, 2026-12-18):
// each board below is a real moment where a reader said something false or
// beside the point; each test fails on the round-1 readers.
import { describe, expect, it } from 'vitest';
import { boardCauses, NO_BOARD_CONTEXT } from './whyCauses';
import { correctionWhy } from './whyUnit';
import { namesAnswer } from './mistakeLadder';

describe('board causes on real games', () => {
  it('a forcing good move (Bxh7+) has no positional cause beside it', () => {
    const fen = '2rq1rk1/pp3ppp/2b1pb2/8/8/3B4/P1QN1PPP/2R1R1K1 w - - 0 17';
    expect(boardCauses(fen, ['d3h7', 'g8h8', 'h7e4'], ['h2h4'], null, NO_BOARD_CONTEXT).map((b) => b.reader)).toEqual([]);
  });
  it('their checking reply (…Qg5+) is the reason, not a piece left with less room', () => {
    const fen = '2rq1r1k/pp3ppB/4p3/3b4/2N4b/7R/P1Q2P1P/2R3K1 w - - 4 21';
    const r = boardCauses(fen, ['c2d2', 'h8h7', 'c4e5'], ['h7d3', 'd8g5', 'h3g3'], null, NO_BOARD_CONTEXT);
    expect(r.some((b) => b.reader === 'piece-activity')).toBe(false);
  });
  it('a move that only took no space is not said to have given it up', () => {
    const fen = 'r1bqkb1r/ppp3pp/5n2/3p1P2/3Q4/2PB4/PP3PPP/RNB1K2R b KQkq - 1 8';
    const sp = boardCauses(fen, ['c7c5', 'd4e3'], ['b7b6', 'e1g1'], null, NO_BOARD_CONTEXT).find((b) => b.reader === 'space');
    if (sp) expect(sp.failsPast).not.toMatch(/gave up/);
  });
  it('the counter-threat names the piece, never its letter', () => {
    const fen = '3r2k1/p5pp/b4p2/2p5/1p6/1P3NP1/PB2r1BP/R6K w - - 0 27';
    const ct = boardCauses(fen, ['g2f1', 'e2b2'], ['a2a3'], null, NO_BOARD_CONTEXT).find((b) => b.reader === 'counter-threat');
    expect(ct?.job).toBe('hits their rook on e2 instead');
  });
  it('a break stopped by landing on its square does not name that square', () => {
    const fen = 'rnbqr1k1/ppp1ppbp/3p1np1/6B1/2PPP3/2N2N1P/PP3PP1/R2QKB1R b KQ - 2 7';
    const w = correctionWhy({ fenBefore: fen, playedSan: 'h6', bestSan: 'c5', replyLineUci: ['g5e3', 'c7c5', 'd4d5'], bestLineUci: ['c7c5', 'd4c5', 'd6c5', 'd1d8', 'e8d8', 'e4e5'], namedSquares: [], costCp: null, standing: null, computedCause: null, context: NO_BOARD_CONTEXT });
    if (w.unit) expect(namesAnswer(w.text, 'c5', fen)).toBe(false);
    // (A line where White does push c5: the break is the line's own.)
    const b = boardCauses(fen, ['c7c5', 'd4c5'], ['h7h6', 'g5e3', 'b8a6', 'c4c5'], null, NO_BOARD_CONTEXT).find((x) => x.reader === 'break-stopped');
    expect(b?.job).toBe('gets there before their c-pawn can');
  });
});
