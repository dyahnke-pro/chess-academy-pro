// ROUND 3 — ACCURACY ON DAVID'S REAL MOMENTS (2026-12-18). The 29 board causes
// the why unit chose on his 170 moments were read by hand against the board
// and the engine line: 11 false, 9 a side effect. Each board below is one of
// them, with its stored engine lines, and each test fails on the code that
// said it. The fixes live in the readers and the shared guard, never here.
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { boardCauses, NO_BOARD_CONTEXT } from './whyCauses';
import { correctionWhy, lineOutcome } from './whyUnit';

interface Real { played: string; fen: string; best: string[]; own: string[]; cost: number }
const R: Record<string, Real> = {
  fxe5: { played: 'fxe5', fen: 'r1bqkb1r/ppp2ppp/2np3n/4p3/5P2/5NP1/PPPPP1BP/RNBQK2R w KQkq - 0 5', best: ['b1c3', 'e5f4', 'd2d4', 'f4g3', 'c1h6', 'g7h6', 'h2g3', 'h8g8', 'd1d2', 'g8g3'], own: ['f4e5', 'd6e5', 'd2d3', 'h6f5', 'c2c3', 'f8c5', 'e2e4'], cost: 112 },
  dxc5: { played: 'dxc5', fen: 'r2qkb1r/p1p2npp/b4p1n/1pp5/3PP3/1P3NP1/P5BP/RNBQ1RK1 w kq - 0 12', best: ['e4e5', 'h6f5', 'e5f6', 'g7f6', 'f3h4', 'd8d4', 'd1d4', 'f5d4', 'g2a8'], own: ['d4c5', 'f8c5', 'g1h1', 'd8d1', 'f1d1', 'h6g4', 'd1d5', 'g4f2', 'h1g1', 'c5b6'], cost: 557 },
  Ndxc2: { played: 'Ndxc2', fen: 'r1b2rk1/pp3pp1/7p/2b1p3/1nBn4/2N3B1/PPP2PPP/1K1R3R b - - 1 16', best: ['c8f5', 'b1c1', 'f5c2', 'd1d2', 'c2f5', 'g3e5', 'd4c6', 'e5d6', 'c5d6', 'd2d6'], own: ['d4c2', 'a2a3', 'c5d4', 'a3b4', 'c2b4', 'c3b5', 'c8f5', 'b1a1', 'a8d8'], cost: 182 },
  f4: { played: 'f4', fen: 'r2qk2r/ppp2ppp/5nb1/3pn3/1P4P1/P2pP2P/2PNNP2/R2QKB1R w KQkq - 0 11', best: ['e2f4', 'd3c2', 'd1c1', 'd5d4', 'c1b2', 'e5c6', 'f4g6', 'h7g6', 'f1g2', 'd4e3'], own: ['f2f4', 'd3c2', 'f4e5', 'c2d1n', 'e5f6', 'd8f6', 'a1d1'], cost: 425 },
  Be6: { played: 'Be6', fen: 'rnbq1rk1/ppp1ppbp/5np1/3p4/5P2/3P1NP1/PPP1P1BP/RNBQ1RK1 b - - 0 6', best: ['c7c5', 'd1e1', 'b8c6', 'e2e4', 'd5e4', 'd3e4', 'e7e5', 'b1c3', 'c6d4', 'f4e5'], own: ['c8e6', 'd1e1', 'd5d4', 'c2c4', 'b8c6', 'b1a3', 'a7a5', 'h2h3', 'c6b4', 'g3g4'], cost: 62 },
  f5k: { played: 'f5', fen: '2qr2k1/R4p1p/4p1p1/2p5/8/3PKQP1/7P/8 b - - 0 31', best: ['d8f8', 'f3f4', 'c8c6', 'h2h4', 'c6b6', 'f4c7', 'b6b4', 'h4h5', 'b4d4', 'e3e2'], own: ['f7f5', 'f3b7', 'c8b7', 'a7b7', 'e6e5', 'b7c7', 'd8d5', 'h2h4', 'h7h6', 'c7e7'], cost: 224 },
  Ne5: { played: 'Ne5', fen: 'r1b2rk1/pp3p2/2n1pqpp/8/4B3/2N2N2/PP3PPP/R2Q1RK1 b - - 1 14', best: ['e6e5', 'h2h3', 'f6g7'], own: ['c6e5', 'f3e5', 'f6e5', 'd1d2', 'g8g7', 'a1d1'], cost: 131 },
  Qe7: { played: 'Qe7', fen: '1r1r4/Qp1b1p1k/4pqpp/8/8/2N2B2/PP3PPP/3RR1K1 b - - 2 20', best: ['f6f4', 'a7e3', 'f4e3', 'f2e3', 'd7c6', 'd1d8', 'b8d8', 'e1d1', 'd8d1', 'f3d1'], own: ['f6e7', 'a7e3', 'd7c6', 'a2a3', 'd8d1', 'e1d1', 'e6e5', 'f3d5', 'b8d8'], cost: 52 },
  f5a: { played: 'f5', fen: '1r1r4/1p2qp1k/1Qb1p1pp/8/4N3/5B2/PP3PPP/3RR1K1 b - - 6 22', best: ['b8a8', 'd1d8', 'a8d8', 'b6b3', 'd8d4', 'b3c3'], own: ['f7f5', 'e4c3', 'e6e5', 'b6e3', 'e5e4', 'f3e2', 'e7b4', 'h2h4'], cost: 53 },
  Re7: { played: 'Re7', fen: '8/6pp/3k1p2/1P3P2/p2Br1P1/P1P4P/5K2/8 b - - 0 36', best: ['d6d5', 'b5b6', 'd5c6', 'f2f3', 'e4e1', 'g4g5'], own: ['e4e7', 'd4e3', 'd6d5', 'b5b6', 'd5c6', 'f2f3', 'e7e5', 'c3c4'], cost: 60 },
  Nxd5: { played: 'Nxd5', fen: 'r1bq1rk1/ppp2pbp/3p1pp1/3P4/1n6/3BPN2/PPP2PPP/RN1Q1RK1 b - - 2 9', best: ['f6f5', 'b1c3', 'g7c3', 'b2c3', 'b4d5', 'c3c4', 'd5b6', 'f3d4', 'c7c5'], own: ['b4d5', 'd3g6', 'h7g6', 'd1d5', 'c7c6', 'd5b3', 'd6d5', 'c2c3', 'f6f5', 'a2a4'], cost: 98 },
  h6: { played: 'h6', fen: 'rnbqr1k1/ppp1ppbp/3p1np1/6B1/2PPP3/2N2N1P/PP3PP1/R2QKB1R b KQ - 2 7', best: ['c7c5', 'd4c5', 'd6c5', 'd1d8', 'e8d8', 'e4e5', 'f6d7', 'e1c1', 'b8c6', 'c3d5'], own: ['h7h6', 'g5e3', 'c7c5', 'd4d5', 'b8a6', 'f1d3', 'e7e6', 'e1g1', 'b7b6', 'd1d2'], cost: 54 },
  f6: { played: 'f6', fen: 'rnbq2kr/1pp2pb1/3p2p1/p2Pp3/2P1P1PP/2N1B3/PP1QBP2/2KR3R b - - 0 18', best: ['h8h4', 'e3g5', 'g7f6', 'g5h4', 'f6h4', 'c1b1', 'h4g5', 'd2e1', 'b8a6'], own: ['f7f6', 'c4c5', 'b8a6', 'c5d6', 'c7d6', 'f2f3', 'c8d7', 'c1b1', 'a6c5'], cost: 157 },
  c6: { played: 'c6', fen: 'r2r4/1qpbk3/3p1p1b/pNpPp1pP/P1P1P1P1/2R2P2/KP1QB3/7R b - - 6 33', best: ['d8b8', 'e2d1', 'e7f8', 'a2b1', 'b7c8', 'c3e3', 'f8g8', 'd1c2', 'b8b6', 'b2b3'], own: ['c7c6', 'd5c6', 'b7c6', 'c3b3', 'd7e6', 'h1d1', 'd8d7', 'b5c3'], cost: 163 },
  Kb6: { played: 'Kb6', fen: '6Br/1k5P/3b1p2/4p1p1/2K1P1P1/1P3P2/8/8 b - - 3 67', best: ['b7c6', 'b3b4', 'd6e7', 'b4b5', 'c6d6', 'b5b6', 'd6c6'], own: ['b7b6', 'c4d5', 'd6c5', 'd5e6', 'c5e3', 'e6f7', 'h8h7', 'g8h7', 'e3f4', 'f7e6'], cost: 171 },
  Nxd4: { played: 'Nxd4', fen: 'r1bqkbnr/pppp2pp/2n5/5p2/3NP3/2P5/PP3PPP/RNBQKB1R b KQkq - 0 5', best: ['f5e4', 'd4c6', 'b7c6', 'd1h5', 'e8e7', 'c1g5', 'g8f6', 'g5f6', 'g7f6'], own: ['c6d4', 'c3d4', 'f8b4', 'c1d2', 'b4d2', 'b1d2', 'f5e4', 'd1h5', 'e8f8', 'f1c4'], cost: 60 },
};
const san = (fen: string, u: string): string => new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;
const why = (r: Real) => correctionWhy({ fenBefore: r.fen, playedSan: r.played, bestSan: san(r.fen, r.best[0]), replyLineUci: r.own.slice(1), bestLineUci: r.best, namedSquares: [], costCp: r.cost, standing: null, computedCause: null, context: NO_BOARD_CONTEXT });
const readers = (r: Real): string[] => boardCauses(r.fen, r.best, r.own, null, NO_BOARD_CONTEXT).map((b) => b.reader);
const boardOf = (r: Real): string | null => { const w = why(r); return w.unit?.cause.board?.reader ?? null; };

describe('false board causes, gone at their reader', () => {
  it('king shelter: a king in the centre has no shield (fxe5, f4 with the king on e1)', () => {
    expect(readers(R.fxe5)).not.toContain('king-shelter');
    expect(readers(R.f4)).not.toContain('king-shelter');
  });
  it('king shelter: a shield pawn pushed with nothing coming at the king in the line (…Kf7, …g5)', () => {
    const kf7 = '4r1k1/4q1pp/5p2/pr3P2/3B4/1PP2Q2/P3pKPP/4R3 b - - 2 27';
    expect(boardCauses(kf7, ['e7a3', 'e1e2', 'e8e2', 'f3e2', 'b5f5', 'f2e3'], ['g8f7', 'h2h3', 'a5a4', 'b3b4', 'e7d7', 'g2g4'], null, NO_BOARD_CONTEXT).some((b) => b.reader === 'king-shelter')).toBe(false);
    const g5 = '2qr2k1/R6p/4p1p1/2p2p2/6P1/3PKQ2/7P/8 b - - 0 32';
    expect(boardCauses(g5, ['c5c4', 'd3d4', 'c4c3', 'f3h3', 'h7h5', 'g4h5', 'c3c2'], ['g6g5', 'g4f5', 'c5c4', 'f3g4', 'c8c5', 'd3d4'], null, NO_BOARD_CONTEXT).some((b) => b.reader === 'king-shelter')).toBe(false);
  });
  it('king shelter under a cost of two pawns the line does not show (…f5 against …Rf8, Qb7 forcing a lost rook ending)', () => {
    expect(boardOf(R.f5k)).toBeNull();
  });
  it('prophylaxis: the stopped move must be played in the line, and still do what it would (…Ndxc2, …Ne5)', () => {
    expect(readers(R.Ndxc2)).not.toContain('prophylaxis');
    expect(readers(R.Ne5)).not.toContain('prophylaxis');
  });
  it('piece activity: a queen with nine squares is not shut in (…Qe7)', () => {
    expect(readers(R.Qe7)).not.toContain('piece-activity');
  });
  it('piece activity, space, a line cut: a capture\'s reason is the trade (…Nxd5, …f6 against …Rxh4, …Nxd4 against …fxe4)', () => {
    expect(readers(R.Nxd5)).not.toContain('piece-activity');
    expect(readers(R.f6)).not.toContain('piece-activity');
    expect(readers(R.f6)).not.toContain('line-cut');
    expect(readers(R.Nxd4)).not.toContain('space');
  });
  it('open file: a file half-open for you is never "left to them" (…f5 against …Ra8)', () => {
    const b = boardCauses(R.f5a.fen, R.f5a.best, R.f5a.own, null, NO_BOARD_CONTEXT).find((x) => x.reader === 'open-file');
    expect(b?.failsPast).toBe('kept your rook off the half-open a-file');
  });
  it('the endgame king: a king one step off the centre is not "far" (…Re7 against …Kd5)', () => {
    expect(readers(R.Re7)).not.toContain('endgame-king');
  });
  it('break stopped: the line must play their break (…h6 against …c5)', () => {
    expect(readers(R.h6)).not.toContain('break-stopped');
    // The same board, with a line where White does push c4-c5: said.
    expect(boardCauses(R.h6.fen, R.h6.best, ['h7h6', 'g5e3', 'b8a6', 'c4c5'], null, NO_BOARD_CONTEXT).some((b) => b.reader === 'break-stopped')).toBe(true);
  });
  it('a guard taken away only when the piece then loses (…c6: d6 still held by the king and the queen)', () => {
    expect(readers(R.c6)).not.toContain('guard-thinned');
  });
});

describe('the shared guard: material the line shows, or a big cost it does not, is the reason', () => {
  it('a promotion is material (…cxd1=N)', () => {
    const student = new Chess(R.f4.fen).turn();
    expect(lineOutcome(R.f4.fen, ['f2f4', 'd3c2', 'f4e5', 'c2d1n'], student, 4).net).toBe(-9 - 1 + 3 - 2);
  });
  it('f4 against Nf4 (four pawns): no positional cause', () => {
    expect(boardOf(R.f4)).toBeNull();
  });
  it('dxc5 against e5 (five pawns, the rook won past the line): no positional cause', () => {
    expect(boardOf(R.dxc5)).toBeNull();
  });
  it('…Kb6 against …Kc6: the line wins the exchange past its horizon, no "king far from the centre"', () => {
    expect(boardOf(R.Kb6)).toBeNull();
  });
  it('…Ndxc2: the knight lost on the line is the reason, never a board cause beside it', () => {
    expect(boardOf(R.Ndxc2)).toBeNull();
  });
});

describe('a contrast where the board shows how the better move does it', () => {
  it('…c5 against …Be6: the pawn that takes the space', () => {
    expect(why(R.Be6).unit?.cause.board?.job).toBe('pushes your c-pawn to take space');
  });
  it('…e5 against …Ne5: the pawn steps off the bishop\'s line', () => {
    const b = boardCauses(R.Ne5.fen, R.Ne5.best, R.Ne5.own, null, NO_BOARD_CONTEXT).find((x) => x.reader === 'piece-activity');
    expect(b?.job).toBe('opens the line for your bishop');
    expect(b?.mechanism).toBe(true);
  });
});

describe('the two round-2 readers with no test', () => {
  it('minor-piece matchup: Ba3 frees the bishop on an open board against their knight; a3 does not', () => {
    const fen = '6k1/pp3ppp/4n3/8/8/2P1P3/PB3PPP/6K1 w - - 0 30';
    const b = boardCauses(fen, ['b2a3'], ['a2a3'], null, NO_BOARD_CONTEXT).find((x) => x.reader === 'minor-matchup');
    expect(b?.job).toBe('leaves your bishop against their knight on an open board');
  });
  it('minor-piece matchup is read after the trade: exd5 …exd5 locks the d-file, no open board', () => {
    const fen = '6k1/pp2nppp/4p3/3p4/3PP3/2B5/PP3PPP/6K1 w - - 0 20';
    expect(boardCauses(fen, ['e4d5', 'e6d5'], ['a2a3'], null, NO_BOARD_CONTEXT).some((x) => x.reader === 'minor-matchup')).toBe(false);
  });
  it('piece out before the pawn: Caro-Kann …Bf5 before …e6; …e6 first shuts it in', () => {
    const c = new Chess(); for (const m of ['e4', 'c6', 'd4', 'd5', 'e5']) c.move(m);
    const b = boardCauses(c.fen(), ['c8f5', 'g1f3', 'e7e6'], ['e7e6', 'g1f3', 'c8d7'], null, NO_BOARD_CONTEXT).find((x) => x.reader === 'piece-out-first');
    expect(b?.job).toBe('gets your bishop out before your pawn shuts it in');
    expect(b?.failsPast).toBe('left your bishop to be shut in behind your pawns');
  });
});
