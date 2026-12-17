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
