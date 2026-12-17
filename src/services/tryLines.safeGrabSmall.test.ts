// A safe pawn grab in the middlegame counts for little (Danya v4 26ZXZEiudhA
// game 0: Nxa6 wins the a6 pawn, and the engine has White only a little better).
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r2r2k1/2pb1ppp/ppn1p2q/2Nn4/P1BP4/1P3N1P/2P2PP1/R2QR1K1 w - - 0 18';
const reads = [
  { evaluation: 96, mate: null, moves: ['c5a6', 'a8a7', 'f3e5', 'c6e5', 'e1e5', 'd7c6', 'c4d5', 'c6d5', 'a6b4', 'd5b7', 'a4a5', 'h6g6'], earlier: null },
  { evaluation: 68, mate: null, moves: ['c5d7', 'd8d7', 'a1c1', 'd5c3', 'd1d3', 'c3a2', 'd3e4', 'd7d6', 'c1a1', 'a2c3', 'e4d3', 'c3d5'], earlier: null },
  { evaluation: 40, mate: null, moves: ['c4d5', 'e6d5', 'c5d7', 'd8d7', 'e1e3', 'h6d6', 'd1d3', 'd7e7', 'a1e1', 'h7h6', 'f3e5', 'c6e5'], earlier: null },
];

describe('one pawn in the middlegame', () => {
  const tries = tryLines({ fen: FEN, reads, rating: 1500, played: null });
  it('Nxa6 is safe, and the pawn counts for little', () => {
    const t = tries.find((x) => x.uci === 'c5a6' && x.claim.kind === 'safe-grab');
    expect(t && renderTryLine(t, 'w', 0)).toBe('Nxa6 is a safe grab: nothing in the line wins the pawn on a6 back. In the middlegame one pawn counts for little: after it the engine has you only a little better.');
  });
  it('the same grab with a clear edge after it says nothing of the kind (control)', () => {
    const big = tryLines({ fen: FEN, reads: [{ ...reads[0], evaluation: 300 }, reads[1], reads[2]], rating: 1500, played: null }).find((x) => x.uci === 'c5a6' && x.claim.kind === 'safe-grab');
    expect(big ? renderTryLine(big, 'w', 0) : '').not.toMatch(/counts for little/);
  });
});
