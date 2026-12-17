// Danya v4 26ZXZEiudhA game 1 (student Black), four false sentences:
//  H1 ply 50 — after …c4, gxf5 and …cxb3 are both on: the settled board is a
//     piece up, so "keep pieces on, your isolated e-pawn" is the wrong plan.
//  H2 ply 77 — …h1=Q lands a queen, not a pawn: no "pawn break", no "pawn guard".
//  H3 ply 51 — after gxf5 …cxb3 is on: a piece for a pawn, not "a pawn more".
//  H4 ply 20 — …Qd6 first priced against a line where White blunders (Bf4):
//     X's worth is what the best reply leaves.
import { describe, it, expect } from 'vitest';
import { quietEnd } from './material';
import { settledPieceLead, structurePlanFact } from './nextPlans';
import { situationLessons } from './situationLesson';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { moveOrder, priceAtBest } from './moveOrder';
import type { AnalysisLine } from '../types';

const AFTER_C4 = 'r5k1/4p3/1p3bpp/3R1b2/1rp3P1/1NP2P1P/PK6/4R3 w - - 0 26';

describe('H1 — the piece lead read on the settled board', () => {
  it('gxf5 …cxb3 axb3 settles to Black a piece up', () => {
    expect(quietEnd(AFTER_C4)?.sans).toEqual(['gxf5', 'cxb3', 'axb3']);
    expect(settledPieceLead(AFTER_C4, 'b')).toBe(3);
  });
  it('an end with a piece still en prise is not settled (the one-capture read stands)', () => {
    // Bxc5 …Nxd3 Bxb6 leaves the bishop on b6 and the knight on d3 both en prise (engine: level)
    expect(quietEnd('r1b2rk1/p1p1qppp/1p1p4/2BPp2P/2P1Pn2/3B2P1/P1P2P1K/R2Q1RN1 b - - 0 17')).toBeNull();
  });
  it('control: …Nxe5 dxe5 …Qxe5 is quiet (the queen on e5 guards the rook on f4)', () => {
    expect(quietEnd('r5k1/2p1p1b1/1p1q2pp/p2pnb2/3P1r2/1NP4P/PP1Q1PP1/2KR3R w - - 0 17')?.sans).toEqual(['dxe5', 'Qxe5']);
  });
  it('no isolated-pawn "keep pieces on" plan when a piece up', () => {
    expect(structurePlanFact(AFTER_C4, 'b')?.id).not.toBe('iqp-mine');
  });
  it('control: level material with an isolated e-pawn still gets the plan', () => {
    const LEVEL = 'rnb3k1/1p2p3/6pp/8/8/5P1P/P7/RNB2K2 w - - 0 1';
    const f = structurePlanFact(LEVEL, 'b');
    expect(f?.id).toBe('iqp-mine');
    expect(f?.text).toMatch(/isolated pawn on e7 — keep pieces on/);
  });
});

describe('H3 — the lead in words is one settled board', () => {
  it('gxf5 with …cxb3 to come is a piece for a pawn, not a pawn more', () => {
    const ls = situationLessons(AFTER_C4.replace(' w - - 0 26', ' w - - 0 26'), 'gxf5');
    expect(ls.some((l) => l.id === 'pawn-up-simple')).toBe(false);
    const far = ls.find((l) => l.id === 'far-ahead-convert');
    expect(far && 'lead' in far ? far.lead : null).toBe('a piece (for a pawn)');
  });
  it('control: a plain pawn won is still a pawn more', () => {
    // 1.e4 d5 2.exd5: nothing takes back on d5 that pays more than the pawn
    const ls = situationLessons('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'exd5');
    expect(ls.some((l) => l.id === 'far-ahead-convert')).toBe(false);
  });
});

describe('H2 — a promotion is not a pawn move', () => {
  const L = (cp: number, moves: string): { evaluation: number; mate: null; moves: string[]; earlier: null } => ({ evaluation: cp, mate: null, moves: moves.split(' '), earlier: null });
  it('…h1=Q is neither a lever nor a pawn guard', () => {
    const FEN = '6k1/4p3/8/5Pp1/1P6/5P2/1R1K3p/2r5 b - - 2 39';
    const reads = [
      L(-3712, 'h2h1q d2e3 c1c3 e3d4 h1f3 b2f2 f3d3 d4e5 c3c1 f2e2 d3e2 e5d4 e2d2 d4e4'),
      L(-603, 'c1a1 f3f4 g5f4 f5f6 h2h1q f6e7 h1d1 d2c3 a1c1 b2c2'),
      L(-574, 'c1f1 b2b3 h2h1q b3d3 f1f3 b4b5 f3f5'),
      L(-567, 'g8h7 d2c1 h2h1q c1d2 h1f3 b4b5 f3f2 d2d1 f2d4 d1e1 d4e5 b2e2 e5c3 e1f2'),
    ];
    const ts = tryLines({ fen: FEN, reads, rating: 1500, played: null }).filter((t) => t.uci === 'h2h1q');
    expect(ts.length).toBeGreaterThan(0);
    expect(ts.some((t) => t.claim.kind === 'lever' || t.claim.kind === 'pawn-guard')).toBe(false);
  });
  it('control: d4 against e5 is still a lever', () => {
    const FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const reads = [L(30, 'f1b5 a7a6 b5a4'), L(20, 'd2d4 e5d4 f3d4'), L(10, 'c2c3 g8f6 d2d4'), L(0, 'b1c3 g8f6')];
    const t = tryLines({ fen: FEN, reads, rating: 1500, played: null }).find((x) => x.uci === 'd2d4' && x.claim.kind === 'lever');
    expect(renderTryLine(t!, 'w', 'k')).toMatch(/d4 hits their pawn on e5: a pawn break/);
  });
});

describe('H4 — the swapped order priced at the best reply', () => {
  const FEN = 'rnbq2k1/ppp1prb1/6pp/2Np4/3P4/2P2N1P/PP3PP1/R1BQK2R b KQ - 1 10';
  const line = (rank: number, evaluation: number, moves: string): AnalysisLine => ({ rank, evaluation, mate: null, moves: moves.split(' ') });
  // after …Nc6: the engine's line, and White's blunder Bf4 (the game's move)
  const best = line(1, 45, 'c5d3 c8f5 e1g1 g6g5 f1e1 f5e4 f3e5 c6e5 d3e5 g7e5 d4e5 e4f5');
  const blunder = line(2, -442, 'c1f4 f7f4 e1g1 d8d6 f1e1 f4f8 b2b4 b7b6 c5d3 g6g5');
  // …Qd6 played first instead (White to move)
  const qd6First = line(1, 30, 'c5d3 b8c6 e1g1 g6g5 f1e1 d6g6 f3e5 c6e5 d3e5 g7e5 e1e5');
  it('against the blunder line the order read "5 pawns worse" (the old pricing)', () => {
    expect(moveOrder(FEN, 'Nc6', 'd8d6', blunder, qd6First, 'student', true)?.text ?? '').toMatch(/5 pawns worse/);
  });
  it('priced at the best reply, …Qd6 first costs nothing: no order claim', () => {
    expect(priceAtBest(blunder, best, 'b').evaluation).toBe(45);
    expect(moveOrder(FEN, 'Nc6', 'd8d6', priceAtBest(blunder, best, 'b'), qd6First, 'student', true)).toBeNull();
  });
  it('control: a line no better than the best keeps its own value', () => {
    const worse = line(3, 60, 'a2a4 d8d6');
    expect(priceAtBest(worse, best, 'b')).toBe(worse);
  });
});
