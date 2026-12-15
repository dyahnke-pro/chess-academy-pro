// The weak pawn steps off its square (mirror -FRuDd_oXz4 #83): h4 takes the
// pawn off h3, so the knight that watched it is free to go.
import { describe, it, expect } from 'vitest';
import { vacatedFor } from './squareReads';
import { renderVacatedFor } from './teachingSentence';

const say = (fen: string, san: string, line: string[]): string | null => {
  const v = vacatedFor(fen, san, line);
  return v ? renderVacatedFor({ mine: true, square: v.square, piece: v.piece, from: v.from, arrives: v.arrives, ...(v.relieved ? { relieved: v.relieved } : {}) }, san) : null;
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
  // THE BOARD FACT DOES NOT HANG ON THE ENGINE'S LINE (mirror #79). The depth-20
  // read after h4 answers …Nc5 Bxc5 …bxc5 Nh3 (the knight arrives a move later)
  // or …Nf4 f3 (it does not come at all in the first moves). The pawn's story —
  // unguarded on h3, guarded on h4 — is the same on all three.
  const H4 = 'r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15';
  const REST = ' On h3 the pawn had no pawn to guard it, so the knight had to watch it. On h4 your pawn on g3 guards it, and nothing is left on h3 for them to take: the knight is free to leave g1.';
  it('the depth-20 top line (…Nc5 Bxc5 …bxc5 Nh3): the knight is headed there, and the pawn fact stays', () => {
    const line = ['Nc5', 'Bxc5', 'bxc5', 'Nh3', 'Qd7', 'Ng1'];
    expect(vacatedFor(H4, 'h4', line)).toMatchObject({ arrives: 'later', nextSan: 'Nh3', relieved: { to: 'h4', guard: 'g3' } });
    expect(say(H4, 'h4', line)).toBe(`h4 clears h3 for your knight on g1, which is headed there.${REST}`);
  });
  it('a line that never brings the knight (…Nf4 f3 …Nxd3 cxd3 …f5 exf5): the pawn fact is said, no arrival is claimed', () => {
    const line = ['Nf4', 'f3', 'Nxd3', 'cxd3', 'f5', 'exf5'];
    expect(vacatedFor(H4, 'h4', line)).toMatchObject({ arrives: null, nextSan: null, piece: 'n', from: 'g1', relieved: { to: 'h4', guard: 'g3' } });
    expect(say(H4, 'h4', line)).toBe(`h4 clears h3 for your knight on g1.${REST}`);
    expect(say(H4, 'h4', [])).toBe(`h4 clears h3 for your knight on g1.${REST}`);
  });
  it('control: no line support and no weak pawn (g2 still guards h3) says nothing', () => {
    const fen = 'r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB2P/P1P2PPK/R2Q1RN1 w - - 3 15';
    expect(say(fen, 'h4', ['Nf4', 'f3', 'Nxd3', 'cxd3'])).toBeNull();
  });
  it('control: a pawn of theirs covers the square left (…g4 on the board): nothing is said without a line', () => {
    const fen = 'r1b2rk1/p1pnqp1p/1p1p2n1/3Pp3/2P1P1p1/3BB1PP/P1P2P1K/R2Q1RN1 w - - 0 15';
    expect(say(fen, 'h4', ['Nf4', 'f3'])).toBeNull();
  });
});
