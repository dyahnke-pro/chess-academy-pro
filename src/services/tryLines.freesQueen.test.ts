// The try frees the queen toward their king (Danya v4 26ZXZEiudhA game 0, Nfe5:
// the queen on d1 can swing to g4, facing the king on g8).
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r2r2k1/2pbnppp/pp2p2q/3n4/P1BP4/1P1N1N1P/2P2PP1/R2QR1K1 w - - 2 19';
const reads = [
  { evaluation: 54, mate: null, moves: ['f3e5', 'd7c6', 'a4a5', 'h6g5', 'c4d5', 'c6d5', 'd1g4', 'g5g4'], earlier: null },
  { evaluation: 52, mate: null, moves: ['d3e5', 'a6a5', 'g2g3', 'd7e8', 'h3h4', 'f7f6', 'e5g4', 'h6h5'], earlier: null },
  { evaluation: 52, mate: null, moves: ['c4d5', 'e7d5', 'c2c4', 'd5e7', 'a4a5', 'h6f6', 'e1e4', 'd7c6'], earlier: null },
];

describe('the try frees the queen toward their king', () => {
  const tries = tryLines({ fen: FEN, reads, rating: 1500, played: null });
  it('Nfe5: the queen on d1 can swing to g4', () => {
    const t = tries.find((x) => x.uci === 'f3e5' && x.claim.kind === 'frees-queen');
    expect(t && renderTryLine(t, 'w', 0)).toBe('Nfe5 clears the way for your queen on d1 to swing over to g4, toward their king.');
  });
  it('Nde5 leaves the f3 knight in the way: no claim (control)', () => {
    expect(tries.some((x) => x.uci === 'd3e5' && x.claim.kind === 'frees-queen')).toBe(false);
  });
});
