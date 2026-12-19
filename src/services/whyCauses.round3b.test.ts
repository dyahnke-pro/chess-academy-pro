// ROUND 3 — THE NEXT FIFTEEN READERS (the census, patterns by name first:
// tactics, then structure, then endgame technique). Each fires on its board,
// contrastively, in players' words. Real boards (David's stored moments)
// where one exists; the endgame techniques on their own computers' boards.
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { boardCauses, NO_BOARD_CONTEXT } from './whyCauses';

const job = (fen: string, good: string[], other: string[], reader: string, cost: number | null = null) =>
  boardCauses(fen, good, other, cost, NO_BOARD_CONTEXT).find((b) => b.reader === reader);
const play = (fen: string, sans: string): string => { const c = new Chess(fen); for (const s of sans.split(' ')) c.move(s); return c.fen(); };

describe('tactics', () => {
  it('real: Bg5 leaves their queen on d8 one safe square (queen net)', () => {
    const fen = 'rn1qkb1r/ppp2ppp/3p4/3P3n/4PBb1/3B1N2/PPP3PP/3QK2R w Kkq - 1 8';
    expect(job(fen, ['f4g5', 'g4f3', 'd1d2'], ['f4e3', 'b8d7', 'd3e2'], 'queen-net')?.job).toBe('leaves their queen on d8 one safe square');
  });
  it('real: a queen offering a queen trade nets nothing (…Qa8 against Qf3)', () => {
    const fen = '2qr2k1/5p1p/4p1p1/rNp1b3/8/3PBQP1/nP1R2KP/R7 b - - 2 25';
    expect(job(fen, ['c8a8', 'f3a8', 'd8a8'], ['a5b5', 'a1a2'], 'queen-net')).toBeUndefined();
  });
  it('real: g4 hits the knight on h5 where it has no safe square (boxed piece)', () => {
    const fen = 'rn3rk1/pppb1qpp/3p1p2/3P3n/3NP3/3B4/PPP1Q1PP/5RK1 w - - 2 14';
    expect(job(fen, ['g2g4', 'f7g6'], ['g1h1', 'b8a6'], 'boxed-piece')?.job).toBe('hits their knight on h5 with a pawn where it has no safe square');
  });
  it('…Bc5 ties their queen to the knight on d4; a pawn guarding a pawn is no tie (real: …f5)', () => {
    expect(job('4kb2/8/8/8/3N4/8/8/3QK3 b - - 0 1', ['f8c5'], ['e8e7'], 'tied-defender')?.job).toBe('ties their queen on d1 to guarding their knight on d4');
    const real = 'r1bq1rk1/5pbp/1ppp1pp1/p7/4P3/P2Q1N1P/1PP1NPP1/R4RK1 b - - 1 15';
    expect(job(real, ['f6f5', 'c2c4', 'g7b2'], ['c8a6', 'c2c4', 'd6d5'], 'tied-defender')).toBeUndefined();
  });
  it('Nf6+ walks the pinned knight out with check (pin break)', () => {
    expect(job('4r1k1/5p1p/8/8/4N3/8/4QPPP/6K1 w - - 0 1', ['e4f6', 'g8g7', 'e2e8'], ['h2h3', 'h7h6'], 'pin-break')?.job).toBe('walks your knight out of the pin with check');
  });
  it('…Ne4 opens the queen\'s road to a check a move later (opens check)', () => {
    const fen = 'rn1q1rk1/pp6/2pbbnpp/3p1p2/3P4/2N1PB2/PPP3PP/R1BQK2R b KQ - 0 13';
    expect(job(fen, ['f6e4', 'f3e4', 'f5e4', 'h1f1', 'd8h4'], ['b8d7', 'e1g1'], 'opens-check')?.job).toBe('opens the line for your queen to check from d8');
  });
  it('real: Qd1 lines the bishop on d2 up in front of the queen on their queen\'s file (pin in waiting)', () => {
    const fen = 'r2qr1k1/p4npp/b4p2/2p5/1p6/1P3NP1/P2B2BP/RN2Q2K w - - 0 20';
    expect(job(fen, ['e1g1', 'a6b7'], ['e1d1', 'a8c8'], 'latent-pin')?.failsPast).toBe("lined your bishop on d2 up in front of your queen on their queen's file");
  });
  it('real: a pawn in front of the king is no pin in waiting (…Kh7)', () => {
    const fen = 'r1b2rk1/pp3p2/4pqpp/4n3/4B3/2N2N2/PP1Q1PPP/R4RK1 b - - 3 15';
    expect(job(fen, ['f6d8', 'd2h6'], ['g8h7', 'f1d1'], 'latent-pin')).toBeUndefined();
  });
  it('real: …Nxe4 makes their knight take back on e4, where …d5 kicks it', () => {
    const fen = 'r1b2rk1/2q1bppp/p1pp1n2/4p3/2B1PP2/2N1B3/PPP1Q1PP/3R1RK1 b - - 0 12';
    expect(job(fen, ['f6e4', 'c3e4', 'd6d5'], ['c8g4', 'f1f3'], 'kick')?.job).toBe('makes their knight take back on e4, where your pawn kicks it');
  });
});

describe('structure', () => {
  it('…dxe5, not …exd5: the other capture hands their knight d4 for good', () => {
    const fen = 'rnbqkb1r/pp3ppp/3pp3/3PP3/8/2P2N2/PP3PPP/RNBQKB1R b KQkq - 0 1';
    expect(job(fen, ['d6e5'], ['e6d5'], 'capture-choice', 120)?.failsPast).toBe('handed their knight d4 for good');
    expect(job(fen, ['d6e5'], ['e6d5'], 'capture-choice', 10)).toBeUndefined();
  });
  it('real: Nc3 in front of the c-pawn with …e5 on d4 (the c-pawn shut in)', () => {
    const fen = 'r1bqkb1r/ppp2ppp/2np3n/4p3/5P2/5NP1/PPPPP1BP/RNBQK2R w KQkq - 0 5';
    expect(job(fen, ['d2d3', 'g7g6'], ['b1c3', 'e5f4'], 'c-pawn-shut')?.failsPast).toMatch(/^put your knight in front of your c-pawn on c2/);
  });
  it('real: …Rd2 puts the rook on the seventh', () => {
    const fen = '3r4/1p2q2k/1Q2p1pp/5p2/8/5PN1/PP3P1P/4R1K1 b - - 0 25';
    expect(job(fen, ['d8d2', 'g3f1'], ['e6e5', 'f3f4'], 'rook-seventh')?.job).toBe('puts your rook on the seventh rank');
  });
});

describe('endgame technique', () => {
  it('…Kd8 takes the opposition; …Kb8 gives it (Fahrni)', () => {
    const before = play('2k5/8/p1P5/P2K4/8/8/8/8 w - - 0 1', 'Kd6');
    expect(job(before, ['c8d8'], ['c8b8'], 'opposition')?.job).toBe('takes the opposition');
  });
  it('Kb4 heads for the weak a6 pawn; h3 leaves the king where it was (king\'s course)', () => {
    expect(job('6k1/5p1p/p5p1/8/8/2K5/5PPP/8 w - - 0 1', ['c3b4'], ['h2h3'], 'king-course')?.job).toBe('heads your king for their weak pawn on a6');
  });
  it('a5 shortens their king\'s walk to the outside passer; Kd3 keeps it a decoy', () => {
    expect(job('8/4kppp/8/8/P7/8/4KPPP/8 w - - 0 1', ['e2d3'], ['a4a5'], 'outside-decoy')?.failsPast).toBe('pushed your outside passed pawn, so their king has less far to go');
  });
  it('b6! gives a pawn so the c-pawn queens (breakthrough)', () => {
    const fen = '6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1';
    expect(job(fen, ['b5b6', 'c7b6', 'a5a6', 'b7a6', 'c5c6', 'g8f7', 'c6c7', 'f7e7', 'c7c8q'], ['g1f2', 'g8f7'], 'breakthrough')?.job).toBe('gives a pawn to break through, so another one queens on c8');
  });
  it('a3 keeps a spare move; a4 throws it away (spare tempo, at its cost)', () => {
    const fen = '8/8/8/4k3/8/4K3/P7/8 w - - 0 1';
    expect(job(fen, ['a2a3'], ['a2a4'], 'spare-tempo', 150)?.job).toBe('pushes the pawn one square and keeps a spare move');
    expect(job(fen, ['a2a3'], ['a2a4'], 'spare-tempo', 40)).toBeUndefined();
  });
});
