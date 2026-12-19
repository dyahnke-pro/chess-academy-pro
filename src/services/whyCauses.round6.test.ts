// THE ROUND-5 READERS (the census in the persona's order, the ones that need
// the read's other lines or their last move), each where it is the cause,
// and the real moments (David's games, 2026-12-18) where a reader was false
// on its first draft. Every board chess.js-legal with both lines; reads are
// Stockfish's own (depth 12), White's view.
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { boardCauses, type BoardContext, type BoardRead } from './whyCauses';

const legal = (fen: string, line: readonly string[]): boolean => {
  const c = new Chess(fen);
  for (const u of line) { try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return false; } }
  return true;
};
const find = (fen: string, good: string[], other: string[], reader: string, ctx: BoardContext = { reads: null, prior: null }) => {
  expect(legal(fen, good) && legal(fen, other)).toBe(true);
  return boardCauses(fen, good, other, null, ctx).find((b) => b.reader === reader) ?? null;
};
const line = (r: readonly BoardRead[], k: number): string[] => [...r[k].moves];

describe('round 5 readers: each the cause on its own board', () => {
  it('capture-order: Nxc6+ first, so the bishop on e2 cannot get away (real board, the reads say Qxe2 first costs two pawns)', () => {
    const fen = 'N2k1b1r/1p2pppp/p1q5/4N3/1n1Pp3/2P3P1/PP2bPP1/R2QK2R w KQ - 0 15';
    const reads: BoardRead[] = [{ evaluation: 834, mate: null, moves: ['e5c6', 'd8e8', 'd1e2', 'b7c6', 'c3b4', 'e7e6'] }, { evaluation: 636, mate: null, moves: ['d1e2', 'b4d3', 'e2d3', 'e4d3', 'e5c6', 'b7c6'] }];
    expect(find(fen, line(reads, 0), line(reads, 1), 'capture-order', { reads, prior: null })?.job).toBe('takes with check first, so the bishop on e2 cannot get away');
  });
  it('takes-first: …Nxf4 takes their bishop before the knight on h5 retreats (David\'s game)', () => {
    const reads: BoardRead[] = [{'evaluation': -183, 'mate': null, 'moves': ['h5f4', 'g4f4', 'a6b5', 'a4b5', 'b6b5', 'b2b3']}, {'evaluation': -103, 'mate': null, 'moves': ['b6a5', 'b5c3', 'h5f4', 'g4f4', 'a5b6', 'c3d1']}, {'evaluation': -100, 'mate': null, 'moves': ['a6b5', 'g4h5', 'b5a4', 'b2b3', 'b6b4', 'h5e5']}, {'evaluation': -6, 'mate': null, 'moves': ['h5f6', 'g4e2', 'h7h6', 'h2h3', 'a6b5']}];
    expect(find('r5k1/p4ppp/bq2p3/1N1p3n/P4BQ1/8/1PP2PPP/4R1K1 b - - 3 20', line(reads, 0), line(reads, 3), 'takes-first', { reads, prior: { fenBefore: 'r5k1/p4ppp/bq2p3/1N1p3n/P4B2/6Q1/1PP2PPP/4R1K1 w - - 2 20', san: 'Qg4' } })?.job).toBe('takes their bishop with your knight first, before it retreats');
  });
  it('takes-first is never taking the attacker: …Qxe6 (a recapture) and …Nxc3 are trades', () => {
    const r64: BoardRead[] = [{'evaluation': 499, 'mate': null, 'moves': ['e7e6', 'e1e6', 'h6h5', 'g3f1', 'h5h4', 'f1e3']}, {'evaluation': 571, 'mate': null, 'moves': ['e7g7', 'e6e3', 'd8d4', 'e3e7', 'g7e7', 'e1e7']}, {'evaluation': 600, 'mate': null, 'moves': ['e7d7', 'e6e3', 'd7d5', 'h2h4', 'd5d2', 'e3e7']}, {'evaluation': 611, 'mate': null, 'moves': ['e7f8', 'e6b6', 'd8d7', 'h2h4', 'f8d6']}];
    expect(find('3r4/1p2q2k/4Q1pp/5p2/5P2/6N1/PP3P1P/4R1K1 b - - 0 27', line(r64, 0), line(r64, 2), 'takes-first', { reads: r64, prior: { fenBefore: '3r4/1p2q2k/1Q2p1pp/5p2/5P2/6N1/PP3P1P/4R1K1 w - - 1 27', san: 'Qxe6' } })).toBeNull();
    const r642: BoardRead[] = [{'evaluation': -108, 'mate': null, 'moves': ['e4c3', 'b2c3', 'e5e4', 'f3d4', 'a6c5', 'd1d2']}, {'evaluation': -50, 'mate': null, 'moves': ['a6c5', 'c3e4', 'c5e4', 'b3b4', 'd8b6', 'a2a3']}, {'evaluation': -17, 'mate': null, 'moves': ['e4c5', 'a2a3', 'e5e4', 'f3e1', 'e4e3', 'b3b4']}, {'evaluation': -9, 'mate': null, 'moves': ['d7f5', 'c3e4', 'f5e4', 'f3h2', 'd8g5', 'e2f3']}];
    expect(find('r2qr1k1/pp1b1pbp/n2p2p1/3Pp3/2P1n3/1PN2N1P/PB2BPP1/R2Q1RK1 b - - 6 14', line(r642, 0), line(r642, 2), 'takes-first', { reads: r642, prior: { fenBefore: 'r2qr1k1/pp1b1pbp/n2p2p1/3Pp3/2P1n2N/1PN4P/PB2BPP1/R2Q1RK1 w - - 5 14', san: 'Nf3' } })).toBeNull();
  });
  it('false-alarm: …Bxg2 goes on with the game, their Nb6 can wait; …Ra7 spends the move on it (David\'s game)', () => {
    const reads: BoardRead[] = [{'evaluation': -124, 'mate': null, 'moves': ['h3g2', 'g1g2', 'b7b5', 'c4a5', 'd4c3', 'b2c3']}, {'evaluation': 71, 'mate': null, 'moves': ['c8e6', 'g2b7', 'a8a7', 'b7g2', 'h3g2', 'g1g2']}, {'evaluation': 74, 'mate': null, 'moves': ['a8a7', 'c4b6', 'c8e6', 'd1b3', 'b8d7', 'b3e6']}, {'evaluation': 148, 'mate': null, 'moves': ['b8c6', 'e5c6', 'b7c6', 'c4b6', 'c8e6', 'b6a8']}];
    expect(find('rnq2rk1/1p2ppbp/p4np1/2p1N3/2Np1P2/2PP2Pb/PP2P1BP/R1BQ1RK1 b - - 3 12', line(reads, 0), line(reads, 2), 'false-alarm', { reads, prior: { fenBefore: 'rnq2rk1/1p2ppbp/p4np1/2p1N3/3p1P2/N1PP2Pb/PP2P1BP/R1BQ1RK1 w - - 2 12', san: 'Nac4' } })?.failsPast).toBe('spent the move answering their threat of Nb6, which could wait');
    // Without their last move the reader is silent, never guessing.
    expect(find('rnq2rk1/1p2ppbp/p4np1/2p1N3/2Np1P2/2PP2Pb/PP2P1BP/R1BQ1RK1 b - - 3 12', line(reads, 0), line(reads, 2), 'false-alarm', { reads, prior: null })).toBeNull();
  });
  it('pattern-fails: …Nxc4 is the free-looking grab, which loses material here (David\'s game)', () => {
    const reads: BoardRead[] = [{'evaluation': 161, 'mate': null, 'moves': ['e7d8', 'c4d3', 'a8b8', 'c2c4', 'c6d4', 'g5f3']}, {'evaluation': 306, 'mate': null, 'moves': ['e7f8', 'e3c5', 'a8d8', 'd5c7', 'd6c4', 'c5f8']}, {'evaluation': 501, 'mate': null, 'moves': ['d6c4', 'd5e7', 'e8e7', 'e3c5', 'c4b2', 'd1b1']}, {'evaluation': 539, 'mate': null, 'moves': ['e7g5', 'e3g5', 'd6c4', 'd5c7', 'c6d4', 'c7e8']}];
    expect(find('r3r1k1/1p1bqpbp/p1nn2p1/3Np1N1/2B1P3/4B3/PPP2PPP/R2Q1RK1 b - - 5 16', line(reads, 0), line(reads, 2), 'pattern-fails', { reads, prior: { fenBefore: 'r3r1k1/1p1bqpbp/p1nn2p1/4p1N1/2B1P3/2N1B3/PPP2PPP/R2Q1RK1 w - - 4 16', san: 'Nd5' } })?.job).toBe('stays away from the free-looking grab, which fails here');
  });
  it('deflection: dxc4 pulls their queen off its guard of the pawn on e5 (real board)', () => {
    expect(find('rn2kbnr/ppp2ppp/8/1Nq1p3/2b5/3P1N2/PPP2PPP/R1BQK2R w KQkq - 0 8', ['d3c4', 'c5c4', 'f3e5'], ['a2a3', 'c4b5'], 'deflection')?.job).toBe('pulls their queen off its guard of the pawn on e5');
  });
  it('desperado: …Nxf3 sells the knight lost anyway; after …Rac8 it goes for nothing, after …Qxb2 it walks off with check', () => {
    const reads: BoardRead[] = [{'evaluation': -522, 'mate': null, 'moves': ['d4f3', 'g2f3', 'd2g5', 'c4g4', 'g5g4', 'f3g4']}, {'evaluation': -391, 'mate': null, 'moves': ['d2b2', 'f3b7', 'd4e2', 'g1h1', 'e2c3', 'b7a8']}, {'evaluation': -98, 'mate': null, 'moves': ['a8c8', 'c4d4', 'd2d4', 'd1d4', 'b4a5', 'f3e4']}, {'evaluation': -67, 'mate': null, 'moves': ['d2g5', 'c4d4', 'b4c5', 'd4d2', 'g5e7', 'g2g3']}];
    const ctx = { reads, prior: { fenBefore: 'r4rk1/pp3ppp/4p3/8/1b1n4/1Q3B2/PP1q1PPP/R2R2K1 w - - 4 17', san: 'Qc4' } };
    expect(find('r4rk1/pp3ppp/4p3/8/1bQn4/5B2/PP1q1PPP/R2R2K1 b - - 5 17', line(reads, 0), line(reads, 2), 'desperado', ctx)?.failsPast).toBe('let your knight on d4 go for nothing');
    expect(find('r4rk1/pp3ppp/4p3/8/1bQn4/5B2/PP1q1PPP/R2R2K1 b - - 5 17', line(reads, 0), line(reads, 1), 'desperado', ctx)).toBeNull();
  });
  it('poisoned-piece: b5 opens the queen\'s diagonal, so …Qxc4 runs into Qxe7 mate (real board)', () => {
    expect(find('r1b1k2r/1pq1bp1p/p4n2/5p2/1PNN4/Q1P5/P4PPP/R3R1K1 w kq - 6 20', ['b4b5', 'e8g8'], ['h2h3', 'c7c4'], 'poisoned-piece')?.job).toBe('makes your knight on c4 poisoned: taking it runs into mate');
  });
  it('chain-base: Bc4 hits the base of their chain on e6 (real board)', () => {
    expect(find('rn1qk1nr/pp2b1pp/2p1p1b1/5pB1/3PN3/5Q2/PPP2PPP/2KR1BNR w kq - 2 10', ['f1c4', 'g8f6'], ['a2a3', 'g8f6'], 'chain-base')?.job).toBe('hits the base of their pawn chain on e6');
  });
  it('king-race: Kf5 gets your king to g7 first; Kd3 lets theirs there first', () => {
    expect(find('8/3k4/8/7P/4K3/8/8/8 w - - 0 50', ['e4f5', 'd7e7'], ['e4d3', 'd7e7'], 'king-race')?.job).toBe('gets your king to g7 first, beside your passed pawn');
  });
});

describe('round 5: side effects on the 801 moments, gone', () => {
  it('piece-cage: Bxc5 takes the bishop it "left room to get out" — the trade is the story', () => {
    const r: BoardRead[] = [{'evaluation': -261, 'mate': null, 'moves': ['e1d1', 'd5f5', 'f3h4', 'f5e6', 'e2e6', 'f7e6']}, {'evaluation': -300, 'mate': null, 'moves': ['c2c4', 'd5d7', 'e7c5', 'b6c5', 'e2e7', 'd7e7']}, {'evaluation': -322, 'mate': null, 'moves': ['e7c5', 'd5c5', 'b2b4', 'c5d6', 'e1d1', 'd6e6']}, {'evaluation': -332, 'mate': null, 'moves': ['h2h3', 'a8e8', 'e2a6', 'h7h6', 'c2c4', 'd5d7']}];
    expect(find('r5kr/2p1Bppp/pp6/2bq4/8/5N2/PPP1Q1PP/4R2K w - - 2 19', line(r, 0), line(r, 2), 'piece-cage')).toBeNull();
  });
  it('back-rank: Rf1 offers the rooks — …Rxf1+ Bxf1 is the trade, not a weak back rank', () => {
    const r: BoardRead[] = [{'evaluation': 595, 'mate': null, 'moves': ['g4g8', 'c8c7', 'g8g7', 'c7d6', 'h4h5', 'd7f6']}, {'evaluation': 593, 'mate': null, 'moves': ['d3f5', 'c8d8', 'g4g8', 'd8e7', 'h1e1', 'e7d6']}, {'evaluation': 543, 'mate': null, 'moves': ['h1g1', 'c8c7', 'g4g7', 'c7c6', 'h4h5', 'd7e5']}, {'evaluation': 538, 'mate': null, 'moves': ['h1f1', 'f3f1', 'd3f1', 'd7f6', 'g4g6', 'f6h5']}];
    expect(find('2k5/1p1n4/8/p2p4/6RP/3B1rp1/PPP5/1K5R w - - 1 30', line(r, 0), line(r, 3), 'back-rank')).toBeNull();
  });
});

describe('round 7: the other move hangs its own piece — that is the story', () => {
  it('piece-cage: …Rf6 against …Rh5, where Qxh5 takes the rook (David\'s game, ply 33)', () => {
    const fen = 'r5k1/pppq2p1/2n1b2p/2Pp1r2/5p1N/2P3PP/PP3PBK/R2Q1R2 b - - 2 17';
    expect(find(fen, ['f5f6', 'g3g4', 'g7g5', 'h4f3', 'h6h5', 'f3g5'], ['f5h5', 'd1h5', 'a8f8', 'a1e1', 'f4g3', 'f2g3'], 'piece-cage')).toBeNull();
  });
});
