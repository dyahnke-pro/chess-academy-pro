// The recapture brings their rooks together on a file (Danya v4 26ZXZEiudhA
// game 0: Nxd7 …Rxd7, and the a8 rook can join on d8).
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r2r2k1/2pb1ppp/ppn1p2q/2Nn4/P1BP4/1P3N1P/2P2PP1/R2QR1K1 w - - 0 18';
const reads = [
  { evaluation: 96, mate: null, moves: ['c5a6', 'a8a7', 'f3e5', 'c6e5', 'e1e5', 'd7c6', 'c4d5', 'c6d5', 'a6b4', 'd5b7', 'a4a5', 'h6g6'], earlier: null },
  { evaluation: 68, mate: null, moves: ['c5d7', 'd8d7', 'a1c1', 'd5c3', 'd1d3', 'c3a2', 'd3e4', 'd7d6', 'c1a1', 'a2c3', 'e4d3', 'c3d5'], earlier: null },
  { evaluation: 40, mate: null, moves: ['c4d5', 'e6d5', 'c5d7', 'd8d7', 'e1e3', 'h6d6', 'd1d3', 'd7e7', 'a1e1', 'h7h6', 'f3e5', 'c6e5'], earlier: null },
];

describe('the recapture doubles their rooks', () => {
  const tries = tryLines({ fen: FEN, reads, rating: 1500, played: null });
  it('Nxd7 …Rxd7: their other rook can join on d8', () => {
    const t = tries.find((x) => x.uci === 'c5d7' && x.claim.kind === 'rooks-double');
    expect(t && renderTryLine(t, 'w', 0)).toBe('If Nxd7 …Rxd7, their other rook can join on d8: two rooks on the half-open d-file.');
  });
  it('Bxd5 …exd5 takes back with a pawn: no claim (control)', () => {
    expect(tries.some((x) => x.uci === 'c4d5' && x.claim.kind === 'rooks-double')).toBe(false);
  });
});

describe('the trade for their poorest piece', () => {
  const tries = tryLines({ fen: FEN, reads, rating: 1500, played: null });
  it('Nxd7 trades the knight for the bishop on d7, which has only c8 and e8', () => {
    const t = tries.find((x) => x.uci === 'c5d7' && x.claim.kind === 'trades-poor');
    expect(t && renderTryLine(t, 'w', 0)).toBe('Nxd7 trades your knight for their bishop on d7, a piece with only c8 and e8 to go to: it rids them of a piece doing little.');
  });
  it('Bxd5 takes the knight on d5, which has more squares: no claim (control)', () => {
    expect(tries.some((x) => x.uci === 'c4d5' && x.claim.kind === 'trades-poor')).toBe(false);
  });
});
