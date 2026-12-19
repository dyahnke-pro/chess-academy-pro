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
