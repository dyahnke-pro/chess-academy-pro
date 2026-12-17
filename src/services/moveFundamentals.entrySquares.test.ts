// Mirror PmStO-m1Eu4 #163 (…Ke7) and #199 (…Bc6): a king or minor guards the
// squares a rook would come in by down an open file.
import { describe, it, expect } from 'vitest';
import { computeMoveFundamentals } from './moveFundamentals';

const led = (fen: string, san: string, side: 'white' | 'black'): string[] =>
  computeMoveFundamentals(fen, san, side).filter((f) => f.id === 'prophylaxis').map((f) => f.led);

describe('the open file\'s entry squares', () => {
  it('…Ke7 guards d7 and d8 against their rooks (one move from the open d-file)', () => {
    expect(led('bnr2k2/5pp1/1p4p1/1Nb1p3/P3P3/2P4P/5PP1/R3RK2 b - - 3 29', 'Ke7', 'black'))
      .toContain('guards d7 and d8, the squares where their rooks would come in down the open d-file');
  });
  it('…Bc6 guards d7 against their doubled rooks on the d-file', () => {
    expect(led('r4n2/1b2kpp1/1p1N2p1/2b1p3/P3P1P1/2PR1P1P/6K1/3R4 b - - 8 36', 'Bc6', 'black'))
      .toContain('guards d7, the square where their rooks would come in down the open d-file');
  });
  it('not said with the queens on', () => {
    expect(led('bnrq1k2/5pp1/1p4p1/1Nb1p3/P3P3/2P4P/5PP1/R2QRK2 b - - 3 29', 'Ke7', 'black').some((x) => /open d-file/.test(x))).toBe(false);
  });
  it('not said when no rook of theirs can reach the file', () => {
    expect(led('bnr2k2/5pp1/1p4p1/1Nb1p3/P3P3/2P4P/5PP1/5K2 b - - 3 29', 'Ke7', 'black').some((x) => /open d-file/.test(x))).toBe(false);
  });
});

// Mirror PmStO-m1Eu4 #89 (…e5 after Nxd6) and #177 (…g5): the head-to-head stop.
describe('the head-to-head stop', () => {
  it('…g5 stops g4 from coming to g5 and hitting the knight on f6', () => {
    const f = computeMoveFundamentals('b1r5/4kpp1/1p3np1/1Nb1p3/P3P1P1/2P2P1P/8/3RRK2 b - - 0 32', 'g5', 'black').map((x) => x.led);
    expect(f).toContain('stops their pawn on g4: it can no longer come to g5, where it would hit your knight on f6');
  });
  it('…e5 stops e4 from coming to e5 and hitting the knight on f6', () => {
    const f = computeMoveFundamentals('3r1rk1/1bqnbppp/pp1Npn2/8/P2QP3/2N4P/1PP2PP1/R1BR1BK1 b - - 0 14', 'e5', 'black').map((x) => x.led);
    expect(f.some((x) => /^stops their pawn on e4: it can no longer come to e5, where it would hit your knight on f6/.test(x))).toBe(true);
  });
  it('a push in front of a pawn whose advance hits nothing says nothing of it', () => {
    const f = computeMoveFundamentals('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 'e5', 'black').map((x) => x.led);
    expect(f.some((x) => /stops their pawn/.test(x))).toBe(false);
  });
});

describe('the head-to-head stop, blocker takeable', () => {
  it('…d5 against d4 with their e4 pawn able to take on d5 says nothing', () => {
    const f = computeMoveFundamentals('r1bqkb1r/pppp1ppp/2n2n2/4p3/3PP3/2N2N2/PPP2PPP/R1BQKB1R b KQkq - 0 4', 'd5', 'black').map((x) => x.led);
    expect(f.some((x) => /stops their pawn on d4/.test(x))).toBe(false);
  });
});
