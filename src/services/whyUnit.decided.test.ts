// THE CONTESTED GATE ON BOARD CAUSES (wiring round 4, 2026-12-18): a swing
// inside an already-decided game is silent (CLAUDE.md, the importance filter).
// In a decided position no positional cause speaks; a tactic or material the
// line shows still does. Real board (David's game): …f5 against …Ra8, +4.6,
// Stockfish WDL 0/0/1000 for Black.
import { describe, expect, it } from 'vitest';
import { correctionWhy, decisionWhy, standingDecided, type ContestedBar } from './whyUnit';
import { READER_KIND, NO_BOARD_CONTEXT } from './whyCauses';

const F5 = '1r1r4/1p2qp1k/1Qb1p1pp/8/4N3/5B2/PP3PPP/3RR1K1 b - - 6 22';
const f5 = (standing: Parameters<typeof correctionWhy>[0]['standing']) => correctionWhy({ fenBefore: F5, playedSan: 'f5', bestSan: 'Ra8', replyLineUci: ['e4c3', 'e6e5', 'b6e3', 'e5e4', 'f3e2'], bestLineUci: ['b8a8', 'd1d8', 'a8d8', 'b6b3', 'd8d4', 'b3c3'], namedSquares: [], costCp: 53, computedCause: null, standing, context: NO_BOARD_CONTEXT });

describe('board causes in a decided position', () => {
  const R1200: ContestedBar = { rating: 1200, conversion: 'grey' };
  const R2200: ContestedBar = { rating: 2250, conversion: 'grey' };
  it('…f5 vs …Ra8 at +4.6: the open file is not said, at any rating', () => {
    // Contested (no read of the standing): the file is the cause, as before.
    expect(f5(null).unit?.cause.board?.reader).toBe('open-file');
    expect(f5({ evalCpWhitePov: 462, wdl: { win: 1000, draw: 0, loss: 0 }, bar: R1200 }).unit?.cause.board ?? null).toBeNull();
  });
  it('THE BAR IS THE RATING: the same +2.5 board speaks for a 1200, is silent for a 2200', () => {
    expect(f5({ evalCpWhitePov: 250, wdl: { win: 990, draw: 10, loss: 0 }, bar: R1200 }).unit?.cause.board?.reader).toBe('open-file');
    expect(f5({ evalCpWhitePov: 250, wdl: { win: 990, draw: 10, loss: 0 }, bar: R2200 }).unit?.cause.board ?? null).toBeNull();
  });
  it('THE RECORD ONLY RAISES IT: a 2200 who rushes won games keeps hearing it at +2.5', () => {
    expect(f5({ evalCpWhitePov: 250, wdl: null, bar: { rating: 2250, conversion: 'red' } }).unit?.cause.board?.reader).toBe('open-file');
    // A proven converter (green) is the rating alone, never lower; amber raises it a pawn.
    const at = (cp: number, bar: ContestedBar): boolean => standingDecided({ evalCpWhitePov: cp, wdl: null, bar });
    expect([at(149, { rating: 2250, conversion: 'green' }), at(150, { rating: 2250, conversion: 'green' })]).toEqual([false, true]);
    expect([at(249, { rating: 2250, conversion: 'short' }), at(250, { rating: 2250, conversion: 'short' })]).toEqual([false, true]);
  });
  it('the bands: four pawns under 1200, three to 1800, two to 2200, one and a half above', () => {
    const bar = (r: number): number => [100, 150, 200, 250, 300, 350, 400, 450].find((cp) => standingDecided({ evalCpWhitePov: cp, wdl: null, bar: { rating: r, conversion: 'grey' } })) ?? -1;
    expect([800, 1199, 1200, 1799, 1800, 2199, 2200, 2700].map(bar)).toEqual([400, 400, 300, 300, 200, 200, 150, 150]);
  });
  it('a tactical cause still speaks in a decided game', () => {
    // Real game: Bf1 hits their rook on e2 (the counter-threat); a3 answers
    // their threat with none of its own. Read as if the game were decided
    // (−2.0 is past a 2250's bar of one and a half pawns).
    const fen = '3r2k1/p5pp/b4p2/2p5/1p6/1P3NP1/PB2r1BP/R6K w - - 0 27';
    const wdl = { win: 0, draw: 20, loss: 980 };
    const lines = [
      { evaluation: -202, mate: null, wdl, moves: ['g2f1', 'e2b2', 'f1a6', 'b2f2', 'f3e1', 'd8d2', 'h1g1', 'd2a2', 'a6c4', 'g8f8'] },
      { evaluation: -474, mate: null, moves: ['a2a3', 'e2b2', 'a3b4', 'a6c8', 'b4c5', 'b2c2', 'a1a7', 'c2c5'] },
      { evaluation: -520, mate: null, moves: ['b2e5', 'f6e5', 'h1g1', 'a6b7', 'a1c1', 'b7f3', 'g2f3', 'e2d2', 'c1c5'] },
      { evaluation: -534, mate: null, moves: ['a1b1', 'a6d3', 'g2f1', 'e2f2', 'f1d3', 'd8d3', 'b2d4', 'c5d4', 'b1e1', 'd3f3'] },
    ];
    expect(READER_KIND['counter-threat']).toBe('tactical');
    const r = decisionWhy({ fenBefore: fen, playedSan: 'Bf1', lines, bar: { rating: 2250, conversion: 'grey' }, prior: null });
    expect(r.unit?.cause.board?.reader).toBe('counter-threat');
  });
  it('the decision reads its standing off its own lines (and the bar)', () => {
    const lines = [
      { evaluation: -462, mate: null, wdl: { win: 0, draw: 0, loss: 1000 }, moves: ['b8a8', 'd1d8', 'a8d8', 'b6b3', 'd8d4', 'b3c3'] },
      { evaluation: -515, mate: null, wdl: { win: 0, draw: 0, loss: 1000 }, moves: ['f7f5', 'e4c3', 'e6e5', 'b6e3', 'e5e4', 'f3e2'] },
    ];
    const r = decisionWhy({ fenBefore: F5, playedSan: 'Ra8', lines, bar: { rating: 1500, conversion: 'grey' }, prior: null });
    expect(r.unit?.cause.board ?? null).toBeNull();
  });
});
