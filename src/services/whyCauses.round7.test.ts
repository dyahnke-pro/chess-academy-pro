// THE ROUND-7 READERS (the census's one-move board readers), each on a real
// board from David's games (2026-12-19 real-game check), and the boards where
// a reader was false on its first draft. Lines are the stored reads' (depth 12).
import { describe, expect, it } from 'vitest';
import { boardCauses } from './whyCauses';

const find = (fen: string, good: string[], other: string[], reader: string) =>
  boardCauses(fen, good, other, null, { reads: null, prior: null }).find((b) => b.reader === reader) ?? null;

describe('round 7 readers on real boards', () => {
  it('own-threat: a3 hits the bishop on b4 — a threat to take it, never a claim to win it', () => {
    const fen = 'r1b1k1nr/ppp2ppp/2n1pq2/8/1bB5/2N2N2/PPPBQPPP/R3K2R w KQkq - 4 9';
    const g = find(fen, ['a2a3', 'b4d6', 'd2g5', 'f6g6', 'e1c1', 'h7h6'], ['e1g1', 'f6e7', 'a2a3', 'b4d6', 'b2b4', 'a7a6'], 'own-threat');
    expect(g?.job).toBe('threatens axb4, taking their bishop on b4');
  });
  it('own-threat: the other move takes the target itself — nothing was left out of danger (…Rxe2+ against …Rbe7)', () => {
    expect(find('4r3/1r3kpp/5p2/p4P2/3B2P1/1PP5/P3RK1P/8 b - - 0 30', ['b7e7', 'e2e7', 'f7e7', 'd4b6'], ['e8e2', 'f2e2', 'h7h5', 'h2h3'], 'own-threat')).toBeNull();
  });
  it('own-threat: in check, the rook on c2 threatened e2 before …Ke8 — the check only held it off', () => {
    expect(find('8/Q3k3/3q1p1b/1P2p1pP/P3P1P1/5P2/KPr1B3/8 b - - 2 43', ['e7e8', 'a7a8', 'd6d8', 'a8a6'], ['c2c7', 'a7e3', 'd6b4', 'e3b3'], 'own-threat')).toBeNull();
  });
  it('second-attacker: Ne5 joins the bishop against f7, where taking is mate', () => {
    const g = find('rn1qkb1r/pbp1pppp/1p3n2/8/2BP4/2N2N2/PPP3PP/R1BQK2R w KQkq - 2 7', ['f3e5', 'e7e6', 'd1e2', 'd8c8'], ['c1g5', 'e7e6', 'd1e2', 'f8b4'], 'second-attacker');
    expect(g?.job).toBe('brings your knight beside your bishop against f7, so taking there is mate');
  });
});

describe('the space correction names the pawn the other move shut in', () => {
  it('…Be6 sits in front of the e-pawn; …c5 takes space (David\'s game)', () => {
    const g = find('rnbq1rk1/ppp1ppbp/5np1/3p4/5P2/3P1NP1/PPP1P1BP/RNBQ1RK1 b - - 0 6', ['c7c5', 'd1e1', 'b8c6', 'e2e4'], ['c8e6', 'd1e1', 'd5d4', 'c2c4'], 'space');
    expect(g?.failsPast).toBe('put your bishop on e6 in front of your e-pawn, which can no longer move');
  });
});

describe('round 8 readers on real boards', () => {
  it('tension-kept is pawn tension only: Bxd7+ against Be2 is a trade, never "took first" (David\'s game)', () => {
    const reads = [{"evaluation":-231,"mate":null,"moves":["b5e2","f7f5","f1d1","e8f7","c3c4","d5f6","d6a3","b7c6","b2b4","h6h5"]},{"evaluation":-235,"mate":null,"moves":["b5d3","h6h5","c3c4","d5e7","f1e1","h5h4","g3g4","e7c6","d4d5","d7b6"]},{"evaluation":-259,"mate":null,"moves":["b5a4","d5b6","a4b3","a6a5","f1d1","g7g5","d6a3","b7c6","d4d6","h6h5"]},{"evaluation":-310,"mate":null,"moves":["b5d7","e8d7","d6a3","d7e8","f1d1","b7c6","d4g4","g7g5","g4d4","h6h5"]}];
    const fen = '2r1k2r/1b1n1pp1/p2Bp2p/1B1n4/3R4/2P2PP1/PP3K1P/5R2 w k - 0 24';
    const got = boardCauses(fen, reads[0].moves, reads[3].moves, 79, { reads, prior: null }).find((b) => b.reader === 'tension-kept');
    expect(got).toBeUndefined();
  });
  it('pin-strain: Qxe5 pins the g7 pawn to the rook, and h6 loses its guard (David\'s game)', () => {
    const g = find('rn1q1bnr/pb1kp1p1/1p5p/2pPp2Q/2B5/8/PPP2PPP/RNB2RK1 w - - 2 10', ['h5e5'], ['c4b5'], 'pin-strain');
    expect(g?.job).toBe('pins their pawn on g7 to their rook, so it can no longer guard their pawn on h6');
  });
});
