// THE WHY UNIT, COMBED (2026-12-17): nine defects a line-by-line read found in
// whyUnit.ts, each on a real board built and checked with chess.js, each
// failing on the code before its fix. Lines are forced captures checked by
// hand, never invented theory.
import { describe, expect, it } from 'vitest';
import { NO_BOARD_CONTEXT } from './whyCauses';
import { Chess } from 'chess.js';
import { conceptAddsName } from './conceptNames';
import { contrastMechanism, correctionWhy, decisionWhy, lineOutcome, type WhyCause } from './whyUnit';

const legal = (fen: string, line: readonly string[]): boolean => {
  const c = new Chess(fen);
  for (const u of line) { try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return false; } }
  return true;
};
const material = (o: Partial<WhyCause>): WhyCause => ({ kind: 'material', direction: 'loss', piece: 'p', by: 'p', square: null, stakesCp: 300, pair: null, capture: true, tradedOnBetter: false, words: null, ...o });

// …Re4 (video 3): the rook goes where their knight takes it. g6 is a pawn move
// beside the king that adds a flight — but the cause is the rook, not the king.
const RE4 = 'r3r1k1/p4ppp/1pp5/n2p2N1/P7/2q5/5PPP/1Q2RBK1 b - - 2 23';

describe('1. the flight square is said only when the cause is about the king', () => {
  it('a rook lost to a knight: no flight square', () => {
    const c = contrastMechanism(RE4, 'e8e4', 'g7g6', material({ piece: 'r', by: 'n', square: 'e4' }), ['e8e4', 'g5e4']);
    expect(c?.kind).not.toBe('flight');
  });
  it('a mate on the worse line: the flight square is the better move\'s job', () => {
    const c = contrastMechanism(RE4, 'e8e4', 'g7g6', { ...material({}), kind: 'mate', piece: null, square: null }, ['e8e4', 'g5e4']);
    expect(c?.kind).toBe('flight');
  });
});

describe('2. material is read to a settled board, past the window', () => {
  // 1.e4 d5 2.Nc3 Nf6 3.d3 Bg4 4.Nge2 Bxe2 5.Bxe2: the bishop takes the
  // knight at ply 8 and the recapture comes at ply 9 — a trade, not a loss.
  const TRADE = ['e2e4', 'd7d5', 'b1c3', 'g8f6', 'd2d3', 'c8g4', 'g1e2', 'g4e2', 'f1e2'];
  const START = new Chess().fen();
  it('the line is legal', () => expect(legal(START, TRADE)).toBe(true));
  it('the recapture at ply 9 is counted: the trade nets nothing', () => {
    expect(lineOutcome(START, TRADE, 'w').net).toBe(0);
  });
  it('a line that ends mid-exchange gives no material cause', () => {
    // …Re4 Nxe4, and the read stops there: the d5-pawn can still take back on e4.
    const r = correctionWhy({ fenBefore: RE4, playedSan: 'Re4', bestSan: 'g6', replyLineUci: ['g5e4'], bestLineUci: ['g7g6', 'e1e8', 'a8e8'], namedSquares: [], costCp: null, standing: null, computedCause: null, context: NO_BOARD_CONTEXT });
    expect(r.unit?.cause.kind ?? 'none').not.toBe('material');
  });
});

describe('2b. the read to its settled board keeps the real loss', () => {
  it('…Re4 Nxe4 dxe4 Qxe4 against …g6 Rxe8+ Rxe8: losing the exchange, no flight square', () => {
    const r = correctionWhy({ fenBefore: RE4, playedSan: 'Re4', bestSan: 'g6', replyLineUci: ['g5e4', 'd5e4', 'b1e4'], bestLineUci: ['g7g6', 'e1e8', 'a8e8'], namedSquares: [], costCp: null, standing: null, computedCause: null, context: NO_BOARD_CONTEXT });
    expect(r.unit?.concept).toBe('board:losing-exchange');
    expect((r as { text: string }).text).not.toMatch(/flight/);
  });
});

describe('3. two lines are compared to the shorter settled horizon', () => {
  // Scandinavian …Bg4??: the better move's line is the 1-ply fallback (the read
  // did not start with Qa5). It proves nothing past its first move.
  const BG4 = 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3';
  it('a 1-ply better line cannot prove the queen loss on the worse one', () => {
    const r = correctionWhy({ fenBefore: BG4, playedSan: 'Bg4', bestSan: 'Qa5', replyLineUci: ['c3d5', 'b8a6', 'f2f3'], bestLineUci: [], namedSquares: [], costCp: null, standing: null, computedCause: null, context: NO_BOARD_CONTEXT });
    expect(r.unit).toBeNull();
  });
  it('the read\'s own better line still proves it', () => {
    const r = correctionWhy({ fenBefore: BG4, playedSan: 'Bg4', bestSan: 'Qa5', replyLineUci: ['c3d5', 'b8a6', 'f2f3'], bestLineUci: ['d5a5', 'd2d4', 'g8f6'], namedSquares: [], costCp: null, standing: null, computedCause: null, context: NO_BOARD_CONTEXT });
    expect(r.unit?.cause).toMatchObject({ kind: 'material', piece: 'q', square: 'd5' });
  });
});

describe('4. a settled pawn is a cause', () => {
  it('1.d4 e5: dxe5 wins a pawn, Nf3 lets it get away', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/3P4/8/PPP1PPPP/RNBQKBNR w KQkq e6 0 2';
    const lines = [
      { evaluation: 120, moves: ['d4e5', 'b8c6', 'g1f3', 'd8e7'] },
      { evaluation: 20, moves: ['g1f3', 'e5e4', 'f3d2', 'd7d5'] },
    ];
    expect(lines.every((l) => legal(fen, l.moves))).toBe(true);
    const r = decisionWhy({ fenBefore: fen, playedSan: 'dxe5', lines, bar: { rating: 1200, conversion: 'grey' }, prior: null });
    expect(r.unit?.cause).toMatchObject({ kind: 'material', direction: 'gain', piece: 'p', stakesCp: 100 });
    expect((r as { text: string }).text).toMatch(/^Your move wins a pawn\./);
  });
  it('1.e4 d5 h3?: their pawn takes your pawn on e4, where Nc3 kept it level', () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2';
    const r = correctionWhy({ fenBefore: fen, playedSan: 'h3', bestSan: 'Nc3', replyLineUci: ['d5e4', 'b1c3', 'g8f6'], bestLineUci: ['b1c3', 'd5e4', 'c3e4', 'g8f6'], namedSquares: [], costCp: null, standing: null, computedCause: null, context: NO_BOARD_CONTEXT });
    expect(r.unit?.cause).toMatchObject({ kind: 'material', direction: 'loss', piece: 'p', square: 'e4' });
    expect((r as { text: string }).text).toMatch(/^Your move let their pawn take your pawn on e4\./);
  });
});

describe('5. the bishop-pair proof runs to the ply the bishop leaves the board', () => {
  // 9.a3 O-O 10.Nd2 a6 11.Bxf6 Bxf6: the pair is given up on moves 5 and 6.
  const FEN = 'r2qk2r/ppp1bpp1/2n1pn1p/3p2B1/3P4/1P3PP1/P1P2PBP/RN1Q1RK1 w kq - 0 9';
  const WORSE = ['e8g8', 'b1d2', 'a7a6', 'g5f6', 'e7f6', 'c2c3', 'b7b5'];
  const BETTER = ['g5c1', 'e8g8', 'b1d2', 'a7a6', 'c2c3', 'b7b5', 'c1b2', 'a6a5'];
  it('the lines are legal', () => { expect(legal(FEN, ['a2a3', ...WORSE])).toBe(true); expect(legal(FEN, BETTER)).toBe(true); });
  it('a bishop-pair cause shows the bishop given up in its proof', () => {
    const r = correctionWhy({ fenBefore: FEN, playedSan: 'a3', bestSan: 'Bc1', replyLineUci: WORSE, bestLineUci: BETTER, namedSquares: [], costCp: null, standing: null, computedCause: null, context: NO_BOARD_CONTEXT });
    if (r.unit?.cause.kind === 'bishop-pair') expect(r.unit.proof.sans).toContain('Bxf6');
  });
});

describe('6. "into the attack" only when their piece hits the square right after the move', () => {
  it('1.e4 e5 Bb5: no pawn hits b5 until …c6 — not said', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2';
    const worse = ['f1b5', 'c7c6', 'g1f3', 'c6b5'];
    expect(legal(fen, worse)).toBe(true);
    const c = contrastMechanism(fen, 'f1b5', 'g1f3', material({ piece: 'b', by: 'p', square: 'b5' }), worse);
    expect(c).toBeNull();   // the old code said "only guard" here too: b5 was empty before the move
  });
});

describe('7. "takes the attacker" only when it is the same piece', () => {
  it('Rxe4 takes the knight; the queen that later takes from e4 came from e7', () => {
    const fen = '6k1/4qppp/8/8/4n3/8/P4PPP/1N2R1K1 w - - 0 1';
    const worse = ['h2h3', 'e4g5', 'a2a3', 'e7e4', 'g1h2', 'e4b1'];
    expect(legal(fen, worse)).toBe(true);
    const c = contrastMechanism(fen, 'h2h3', 'e1e4', material({ piece: 'n', by: 'q', square: 'b1' }), worse);
    expect(c?.kind).not.toBe('takes-attacker');
  });
});

describe('8. "its only guard" only when it was the only guard', () => {
  it('Nd2 blocks the queen\'s guard of d4, but the queen guarded it too', () => {
    const fen = '4k3/8/8/8/3P4/5N2/8/3QK3 w - - 0 1';
    const c = contrastMechanism(fen, 'f3d2', 'e1e2', material({ piece: 'p', by: 'q', square: 'd4' }), ['f3d2']);
    expect(c?.kind).not.toBe('only-guard');
  });
});

describe('17.6 a concept the cause already says in other words is not added', () => {
  it('"keeps your king able to castle" is king safety', () => {
    expect(conceptAddsName('board:king-safety', 'Your move keeps your king able to castle')).toBe(false);
    expect(conceptAddsName('board:losing-exchange', 'Your move let their knight take your rook on e4')).toBe(true);
  });
});
