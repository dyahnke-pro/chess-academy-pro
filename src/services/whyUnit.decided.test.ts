// THE CONTESTED GATE ON BOARD CAUSES (wiring round 4, 2026-12-18): a swing
// inside an already-decided game is silent (CLAUDE.md, the importance filter).
// In a decided position no positional cause speaks; a tactic or material the
// line shows still does. Real board (David's game): …f5 against …Ra8, +4.6,
// Stockfish WDL 0/0/1000 for Black.
import { describe, expect, it } from 'vitest';
import { correctionWhy, decisionWhy } from './whyUnit';
import { READER_KIND } from './whyCauses';

const F5 = '1r1r4/1p2qp1k/1Qb1p1pp/8/4N3/5B2/PP3PPP/3RR1K1 b - - 6 22';
const f5 = (standing: Parameters<typeof correctionWhy>[0]['standing']) => correctionWhy({ fenBefore: F5, playedSan: 'f5', bestSan: 'Ra8', replyLineUci: ['e4c3', 'e6e5', 'b6e3', 'e5e4', 'f3e2'], bestLineUci: ['b8a8', 'd1d8', 'a8d8', 'b6b3', 'd8d4', 'b3c3'], namedSquares: [], costCp: 53, computedCause: null, standing });

describe('board causes in a decided position', () => {
  it('…f5 vs …Ra8 at +4.6: the open file is not said', () => {
    // Contested (no read of the standing): the file is the cause, as before.
    expect(f5(null).unit?.cause.board?.reader).toBe('open-file');
    const r = f5({ evalCpWhitePov: 462, wdl: { win: 1000, draw: 0, loss: 0 } });
    expect(r.unit?.cause.board ?? null).toBeNull();
  });
  it('the eval alone decides past six pawns when no WDL was read', () => {
    expect(f5({ evalCpWhitePov: 700, wdl: null }).unit?.cause.board ?? null).toBeNull();
    expect(f5({ evalCpWhitePov: 462, wdl: null }).unit?.cause.board?.reader).toBe('open-file');
  });
  it('a tactical cause still speaks in a decided game', () => {
    // Real game: Bf1 hits their rook on e2 (the counter-threat); a3 answers
    // their threat with none of its own. Read as if the game were decided.
    const fen = '3r2k1/p5pp/b4p2/2p5/1p6/1P3NP1/PB2r1BP/R6K w - - 0 27';
    const wdl = { win: 0, draw: 20, loss: 980 };
    const lines = [
      { evaluation: -202, mate: null, wdl, moves: ['g2f1', 'e2b2', 'f1a6', 'b2f2', 'f3e1', 'd8d2', 'h1g1', 'd2a2', 'a6c4', 'g8f8'] },
      { evaluation: -474, mate: null, moves: ['a2a3', 'e2b2', 'a3b4', 'a6c8', 'b4c5', 'b2c2', 'a1a7', 'c2c5'] },
      { evaluation: -520, mate: null, moves: ['b2e5', 'f6e5', 'h1g1', 'a6b7', 'a1c1', 'b7f3', 'g2f3', 'e2d2', 'c1c5'] },
      { evaluation: -534, mate: null, moves: ['a1b1', 'a6d3', 'g2f1', 'e2f2', 'f1d3', 'd8d3', 'b2d4', 'c5d4', 'b1e1', 'd3f3'] },
    ];
    expect(READER_KIND['counter-threat']).toBe('tactical');
    const r = decisionWhy({ fenBefore: fen, playedSan: 'Bf1', lines, rating: 1387 });
    expect(r.unit?.cause.board?.reader).toBe('counter-threat');
  });
  it('the decision reads its standing off its own lines', () => {
    const lines = [
      { evaluation: -462, mate: null, wdl: { win: 0, draw: 0, loss: 1000 }, moves: ['b8a8', 'd1d8', 'a8d8', 'b6b3', 'd8d4', 'b3c3'] },
      { evaluation: -515, mate: null, wdl: { win: 0, draw: 0, loss: 1000 }, moves: ['f7f5', 'e4c3', 'e6e5', 'b6e3', 'e5e4', 'f3e2'] },
    ];
    const r = decisionWhy({ fenBefore: F5, playedSan: 'Ra8', lines, rating: 1500 });
    expect(r.unit?.cause.board ?? null).toBeNull();
  });
});
