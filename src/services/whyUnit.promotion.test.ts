// THE PROMOTION EVENT (wiring round 4, 2026-12-18): a pawn that queens is the
// reason, read off the line like a mate. Real board (David's game, ply 83):
// …hxg6 holds; …Rb8 lets gxh7 run through to h8.
import { describe, expect, it } from 'vitest';
import { NO_BOARD_CONTEXT } from './whyCauses';
import { decisionWhy, correctionWhy } from './whyUnit';

const FEN = '8/1r4pp/1P4P1/5P2/p2B4/PkP2K2/8/8 b - - 0 42';
const LINES = [
  { evaluation: 16, mate: null, moves: ['h7g6', 'f5g6', 'b3a3', 'f3e4', 'a3b3', 'e4d5', 'a4a3', 'd5c6', 'a3a2', 'c3c4'] },
  { evaluation: 292, mate: null, moves: ['h7h5', 'd4g7', 'b7g7', 'f3f4', 'h5h4', 'b6b7', 'g7b7', 'f5f6', 'b7b6', 'f6f7'] },
  { evaluation: 372, mate: null, moves: ['h7h6', 'd4g7', 'b7g7', 'b6b7', 'g7b7', 'f5f6', 'b7b6', 'f6f7', 'b6f6', 'f3e4'] },
  { evaluation: 511, mate: null, moves: ['b7b8', 'g6h7', 'b3a3', 'd4g7', 'b8b6', 'h7h8r'] },
];

describe('the promotion cause', () => {
  it('…Rb8 lets their pawn promote: said as the promotion, with its line', () => {
    const r = decisionWhy({ fenBefore: FEN, playedSan: 'hxg6', lines: LINES, bar: { rating: 1500, conversion: 'grey' }, prior: null });
    expect(r.unit?.cause.kind).toBe('promotion');
    expect(r.unit?.concept).toBe('motif:promotion');
    if (!r.unit) return;
    expect(r.unit.contrast.san).toBe('Rb8');
    expect(r.text).toBe('Your move keeps their pawn from promoting. Rb8 would let their pawn take on h7, a step from promoting.');
    // One engine read cannot vouch for h8 six plies out: the proof is the
    // near half, the pawn's arrival on the seventh (gxh7), a board fact.
    expect(r.unit.proof.sans).toEqual(['Rb8', 'gxh7']);
  });
  it('the correction: …Rb8 played, …hxg6 better — your move let them promote', () => {
    const r = correctionWhy({ fenBefore: FEN, playedSan: 'Rb8', bestSan: 'hxg6', replyLineUci: LINES[3].moves.slice(1), bestLineUci: LINES[0].moves, namedSquares: [], costCp: 495, computedCause: null, standing: null, context: NO_BOARD_CONTEXT });
    expect(r.unit?.cause.kind).toBe('promotion');
    if (r.unit) expect(r.text).toMatch(/^Your move let their pawn take on h7, a step from promoting/);
  });
  it('a promotion the line proves (near) is said as the promotion itself', () => {
    // White to move: b8=Q at once; the other move lets the rook stop it.
    const fen = '8/1P4k1/8/8/8/6K1/r7/8 w - - 0 1';
    const r = correctionWhy({ fenBefore: fen, playedSan: 'Kf4', bestSan: 'b8=Q', replyLineUci: ['a2b2', 'f4e5', 'b2b7'], bestLineUci: ['b7b8q', 'a2a3', 'g3f4'], namedSquares: [], costCp: 900, computedCause: null, standing: null, context: NO_BOARD_CONTEXT });
    expect(r.unit?.cause.kind).toBe('promotion');
    if (r.unit) expect(r.text).toMatch(/promotion on b8 slip/);
  });
  it('a promotion traded straight back is no cause (the count is level)', () => {
    const fen = '2r5/1P4k1/8/8/8/6K1/8/8 w - - 0 1';
    const r = correctionWhy({ fenBefore: fen, playedSan: 'Kf4', bestSan: 'b8=Q', replyLineUci: ['c8b8', 'f4e5', 'b8b7'], bestLineUci: ['b7b8q', 'c8b8', 'g3f4', 'g7f6'], namedSquares: [], costCp: 900, computedCause: null, standing: null, context: NO_BOARD_CONTEXT });
    expect(r.unit?.cause.kind ?? null).not.toBe('promotion');
    expect(r.unit === null || r.unit.cause.kind !== 'promotion').toBe(true);
  });
  it('a promotion that takes their queen is the capture\'s story, not "promote on d1" (f4 against Nf4)', () => {
    const fen = 'r2qk2r/ppp2ppp/5nb1/3pn3/1P4P1/P2pP2P/2PNNP2/R2QKB1R w KQkq - 0 11';
    const r = correctionWhy({ fenBefore: fen, playedSan: 'f4', bestSan: 'Nf4', replyLineUci: ['d3c2', 'f4e5', 'c2d1n', 'e5f6', 'd8f6'], bestLineUci: ['e2f4', 'd3c2', 'd1c1', 'd5d4', 'c1b2', 'e5c6'], namedSquares: [], costCp: 425, computedCause: null, standing: null, context: NO_BOARD_CONTEXT });
    expect(r.unit?.cause.kind).not.toBe('promotion');
  });
  it('a promoted piece taken straight back is no promotion (…Kf8: Rxg8, hxg8=Q, Kxg8)', () => {
    const fen = '4k1Br/7P/4Kp2/4p1p1/4P1P1/1P3P2/8/8 b - - 2 71';
    const r = correctionWhy({ fenBefore: fen, playedSan: 'Kf8', bestSan: 'f5', replyLineUci: ['e6f6', 'h8g8', 'h7g8q', 'f8g8', 'f6e5'], bestLineUci: ['f6f5', 'e4f5', 'e8f8', 'f5f6', 'f8e8', 'b3b4'], namedSquares: [], costCp: 129, computedCause: null, standing: null, context: NO_BOARD_CONTEXT });
    expect(r.unit?.cause.kind ?? null).not.toBe('promotion');
  });
});
