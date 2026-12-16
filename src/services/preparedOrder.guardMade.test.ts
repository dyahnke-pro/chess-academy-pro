// Mirror build 9, -FRuDd_oXz4 #39: Kh2 …Nh5 g3 — the pawn keeps the knight
// out of f4, and it works because the king on h2 guards h3 (with the king
// still on g1, …Bxh3 would win the pawn).
import { describe, it, expect } from 'vitest';
import { guardMade } from './preparedOrder';
import { renderPreparedOrder } from './teachingSentence';

const HISTORY = ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'd4', 'Bb4', 'd5', 'Ne7', 'Bd3', 'd6', 'O-O', 'Bxc3', 'bxc3', 'Ng6', 'h3', 'O-O', 'c4', 'b6', 'Be3', 'Qe7', 'Kh2', 'Nh5'];
const FEN = 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBN1P/P1P2PPK/R2Q1R2 w - - 4 13';

describe('guardMade — the answer the previous move readied', () => {
  it('g3 answers …Nh5, readied by Kh2', () => {
    const g = guardMade(FEN, 'g3', HISTORY);
    expect(g).not.toBeNull();
    expect(renderPreparedOrder(g!, 'your')).toBe('Your pawn on g3 answers …Nh5: it keeps their knight out of f4. Kh2 readied it: from h2 your king guards your pawn on h3, and with the king still on g1, …Bxh3 would have won it.');
  });
  it('control: another pawn move keeps nothing out', () => {
    expect(guardMade(FEN, 'a4', HISTORY)).toBeNull();
  });
  it('control: the previous move guards nothing the push needed (king never moved)', () => {
    // Same moves with Re1 instead of Kh2: the king on g1, h3 unguarded.
    const h = [...HISTORY.slice(0, 22), 'Re1', 'Nh5'];
    const fen = 'r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBN1P/P1P2PP1/R2QR1K1 w - - 4 13';
    expect(guardMade(fen, 'g3', h)).toBeNull();
  });
});
