// The result refuter on the Danya v4 boards (26ZXZEiudhA game 0), saved depth-12 reads.
import { describe, it, expect } from 'vitest';
import { standingRefutations, smallerShift } from './weighedMoves';

// White to move: Bc6+ is best; Nxd7 takes the rook on d7 for the knight.
const NXD7_FEN = 'r3k3/2pr2pp/pp6/3BNpNb/P2P1P2/1P5P/2P2P2/R5K1 w - - 0 31';
const NXD7_READS = [
  { evaluation: 765, mate: null, moves: ['d5c6', 'e8e7', 'c6a8', 'h7h6', 'g5f3', 'h5f3', 'a8f3', 'd7d6'], earlier: null },
  { evaluation: 717, mate: null, moves: ['d5a8', 'd7d4', 'a8c6', 'e8e7', 'c6f3', 'h5f3', 'e5f3', 'd4d8'], earlier: null },
  { evaluation: 668, mate: null, moves: ['e5d7', 'a8d8', 'd5c6', 'd8d7', 'a1e1', 'e8d8', 'g5e6', 'd8c8'], earlier: null },
];

describe('a try whose line wins material never "achieves nothing"', () => {
  it('Nxd7 wins the exchange, and gives back part of the edge against Bc6+', () => {
    const t = standingRefutations({ fen: NXD7_FEN, student: 'w', rating: 1500, reads: NXD7_READS }).find((x) => x.san === 'Nxd7');
    expect(t?.text).toBeDefined();
    expect(t?.text).not.toMatch(/achieves nothing/);
    expect(t?.text).toMatch(/Nxd7 wins the exchange, but gives back part of your edge\./);
  });
  it('a try that wins nothing still achieves nothing (control)', () => {
    expect(smallerShift(250, true, false, 60, 'It', null)).toBe('It achieves nothing, and gives back part of your edge.');
  });
});
