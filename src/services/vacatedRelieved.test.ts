// The weak pawn steps off its square (mirror -FRuDd_oXz4 #83): h4 takes the
// pawn off h3, so the knight that watched it is free to go.
import { describe, it, expect } from 'vitest';
import { vacatedFor } from './squareReads';
import { renderVacatedFor } from './teachingSentence';

const say = (fen: string, san: string, line: string[]): string | null => {
  const v = vacatedFor(fen, san, line);
  return v ? renderVacatedFor({ mine: true, square: v.square, piece: v.piece, from: v.from, ...(v.relieved ? { relieved: v.relieved } : {}) }, san) : null;
};

describe('a pawn that steps off the square it was weak on', () => {
  it('15.h4: the h3 pawn had no pawn guard and the g1 knight watched it; on h4 g3 guards it', () => {
    const fen = 'r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15';
    expect(vacatedFor(fen, 'h4', ['Nf4', 'Nh3'])?.relieved).toEqual({ to: 'h4', guard: 'g3' });
    expect(say(fen, 'h4', ['Nf4', 'Nh3'])).toBe('h4 clears h3 for your knight on g1, which goes there next. On h3 the pawn had no pawn to guard it, so the knight had to watch it. On h4 your pawn on g3 guards it, and nothing is left on h3 for them to take: the knight is free to leave g1.');
  });
  it('a pawn that was pawn-guarded on its old square: only the cleared square is said', () => {
    // the same board with the g-pawn still on g2: h3 is guarded by a pawn, so nothing was weak
    const fen = 'r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB2P/P1P2PPK/R2Q1RN1 w - - 3 15';
    expect(say(fen, 'h4', ['Nf4', 'Nh3'])).toBe('h4 clears h3 for your knight on g1, which goes there next.');
  });
});
