// The guard a pawn try gives up for good (mirror 26ZXZEiudhA #121): a4 takes
// the a-pawn's guard off the knight on b3, and no white pawn can cover b3
// again. Control: h4 guards no piece
// from h3, so it gives up nothing.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r5k1/2p1p1b1/1pnq2pp/p2p1b2/3P1r2/1NP2N1P/PP1Q1PP1/2KR3R w - - 0 16';
const L = (cp: number, moves: string): { evaluation: number; mate: null; moves: string[]; earlier: null } => ({ evaluation: cp, mate: null, moves: moves.split(' '), earlier: null });
const reads = [
  L(-540, 'f3e5 c6e5 d4e5 g7e5 d2d5 d6d5 d1d5 e5d6 b3d4 f4f2'),
  L(-573, 'h1g1 a5a4 f3e5 c6e5 d4e5 g7e5 d2d5 d6d5 d1d5 a4b3'),
  L(-640, 'a2a4 f5e4 h1e1 a8f8'),
  L(-650, 'h3h4 f4f3 g2f3 f5e4'),
];

describe('guard-gone', () => {
  it('a4 gives up b3 for good', () => {
    const t = tryLines({ fen: FEN, reads, rating: 1500, played: null }).find((x) => x.claim.kind === 'guard-gone');
    expect(t?.uci).toBe('a2a4');
    expect(renderTryLine(t!, 'b', 'k')).toMatch(/a4 takes the last pawn guard off their knight on b3, and no pawn of theirs can ever cover b3 again/);
  });
  it('the h4 read is legal and weighed', () => {
    expect(tryLines({ fen: FEN, reads, rating: 1500, played: null }).some((x) => x.uci === 'h3h4')).toBe(true);
  });
  it('control: h4 (h3 guarded no piece) gives up nothing', () => {
    const t = tryLines({ fen: FEN, reads, rating: 1500, played: null }).filter((x) => x.claim.kind === 'guard-gone' && x.uci === 'h3h4');
    expect(t).toHaveLength(0);
  });
});
