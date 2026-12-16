// Mirror build 15, 6si_sctYAS0 #121: the open b-file is for later — the rook
// on a1 takes it from b1 once the knight leaves.
import { describe, it, expect } from 'vitest';
import { readPosition } from './positionalRead';

describe('positionalRead — the open file for later', () => {
  it('before O-O: the b-file is open, the knight on b1 stands in the rook\'s way', () => {
    const fen = 'r3kbnr/p4ppp/1qn1p3/4P3/2pP4/5N2/2P2PPP/RNBQK2R w KQkq - 0 12';
    const t = readPosition(fen, 'white').map((o) => o.text);
    expect(t).toContain('The b-file is open and no rook is on it yet: once your knight leaves b1, Rb1 puts your rook on a1 there, ready to use the file later.');
  });
  it('control: the knight already out — the rook reaches b1 at once, the later read is not said', () => {
    const fen = 'r3kbnr/p4ppp/1qn1p3/4P3/2pP4/2N2N2/2P2PPP/R1BQK2R w KQkq - 0 12';
    expect(readPosition(fen, 'white').some((o) => /ready to use the file later/.test(o.text))).toBe(false);
  });
});
