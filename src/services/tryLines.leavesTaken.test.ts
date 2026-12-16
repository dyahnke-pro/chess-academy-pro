// The piece the best move saves is taken after the try (Danya v4 26ZXZEiudhA
// game 0: Rxd1 leaves the g4 knight, and …fxg4 takes it; Nge5 moves it first).
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r2rb1k1/2p1n1pp/pp2R3/5p2/P2P1PN1/1P1B1N1P/2P2P2/R2n2K1 w - - 0 25';
const reads = [
  { evaluation: 495, mate: null, moves: ['g4e5', 'e7d5', 'a1d1', 'b6b5', 'd1e1', 'd5f4', 'd3f5', 'b5a4'], earlier: null },
  { evaluation: 487, mate: null, moves: ['g4h2', 'e7d5', 'a1d1', 'd5f4', 'e6e1', 'f4h3', 'g1f1', 'e8h5'], earlier: null },
  { evaluation: 415, mate: null, moves: ['e6e7', 'f5g4', 'h3g4', 'd1c3', 'a1e1', 'b6b5', 'e1e5', 'b5a4'], earlier: null },
  { evaluation: 384, mate: null, moves: ['a1d1', 'f5g4', 'e6e7', 'g4f3', 'e7c7', 'd8c8', 'c7c8', 'a8c8'], earlier: null },
];

describe('the try leaves the piece the best move saves', () => {
  const tries = tryLines({ fen: FEN, reads, rating: 1500, played: null });
  it('Rxd1: …fxg4 takes your knight on g4, which Nge5 moves away first', () => {
    const t = tries.find((x) => x.uci === 'a1d1' && x.claim.kind === 'leaves-taken');
    expect(t && renderTryLine(t, 'w', 'k')).toBe('If Rxd1, …fxg4 takes your knight on g4. Nge5 moves it away first.');
  });
  it('Ngh2 moves the knight itself: no claim (control)', () => {
    expect(tries.some((x) => x.uci === 'g4h2' && x.claim.kind === 'leaves-taken')).toBe(false);
  });
});
