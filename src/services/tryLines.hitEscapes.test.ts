// The piece a try hits gets out in the line (Danya v4 26ZXZEiudhA game 0: after
// Nxa6, …Bc8 hits the knight, and Bxd5 …exd5 Nxc7 gets it out). Reads: Stockfish
// 18 depth 14/16 (MultiPV 3 and …Bc8 on its own), saved here.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r2r2k1/2pb1ppp/Npn1p2q/3n4/P1BP4/1P3N1P/2P2PP1/R2QR1K1 b - - 0 18';
const reads = [
  { evaluation: -103, mate: null, moves: ['h6f4', 'c4b5', 'c6e7', 'c2c4', 'c7c6', 'g2g3', 'f4f6', 'c4d5', 'c6b5', 'd5e6', 'f7e6', 'a6c7'], earlier: null },
  { evaluation: -104, mate: null, moves: ['c6e7', 'b3b4', 'd7c8', 'b4b5', 'c8b7', 'c4f1', 'c7c5', 'c2c4', 'd5f4', 'a4a5', 'e7f5', 'a5b6'], earlier: null },
  { evaluation: -109, mate: null, moves: ['a8a7', 'c4b5', 'c6e7', 'c2c4', 'd7b5', 'a4b5', 'd5f4', 'h3h4', 'c7c6', 'a6b4', 'a7a1', 'd1a1'], earlier: null },
  { evaluation: 329, mate: null, moves: ['d7c8', 'c4d5', 'e6d5', 'a6c7', 'a8b8', 'f3e5', 'c8h3', 'g2h3', 'b8c8', 'e5c6', 'h6c6', 'c7b5'], earlier: null },
];

describe('the hit piece gets out', () => {
  const tries = tryLines({ fen: FEN, reads, rating: 1500, played: null });
  it('…Bc8 hits the knight on a6, and Bxd5 …exd5 Nxc7 gets it out', () => {
    const t = tries.find((x) => x.uci === 'd7c8' && x.claim.kind === 'hit-escapes');
    expect(t && renderTryLine(t, 'w', 0)).toBe('If …Bc8 hits your knight on a6, it has no safe square, but Bxd5 …exd5 Nxc7 gets it out.');
  });
  it('a try that hits nothing new says nothing of the kind (control)', () => {
    expect(tries.some((x) => x.uci === 'a8a7' && x.claim.kind === 'hit-escapes')).toBe(false);
  });
  it('the line that gets it out is no "trapped" (mirror v4 game 0 ply 34)', () => {
    expect(tries.some((x) => x.uci === 'd7c8' && x.claim.kind === 'trapped')).toBe(false);
  });
});
