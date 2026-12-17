// The piece the best move takes gets away after the try (Danya v4 26ZXZEiudhA
// game 0: Qe1 lets the queen on f4 out with …Qxf3; gxf4 takes it first).
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r2rb1k1/2p1n1pp/pp2R3/5p2/P2P1qN1/1PnB1NPP/2P2P2/R2Q2K1 w - - 1 24';
const reads = [
  { evaluation: 477, mate: null, moves: ['g3f4', 'c3d1', 'g4e5', 'e7d5', 'a1d1', 'b6b5', 'd1e1', 'd5f4'], earlier: null },
  { evaluation: 466, mate: null, moves: ['g4h2', 'c3d1', 'g3f4', 'e7g6', 'a1d1', 'g6f4', 'e6e5', 'e8c6'], earlier: null },
  { evaluation: 414, mate: null, moves: ['e6e7', 'c3d1', 'g3f4', 'f5g4', 'h3g4', 'd1c3', 'f4f5', 'c3d5'], earlier: null },
  { evaluation: 339, mate: null, moves: ['d1e1', 'f4f3', 'g4e5', 'f3h5', 'e1c3', 'e7d5', 'c3c4', 'b6b5'], earlier: null },
  { evaluation: -3, mate: null, moves: ['d1d2', 'f4d2', 'f3d2', 'e7c6', 'g4e3', 'c6d4', 'e6e7', 'd8d7'], earlier: null },
];

describe('the try lets the piece the best move takes get away', () => {
  const tries = tryLines({ fen: FEN, reads, rating: 1500, played: null });
  it('Qe1: their queen on f4 gets away with …Qxf3, and gxf4 takes it first', () => {
    const t = tries.find((x) => x.uci === 'd1e1' && x.claim.kind === 'lets-escape');
    expect(t && renderTryLine(t, 'w', 'k')).toBe('If Qe1, their queen on f4 gets away with …Qxf3. gxf4 takes it first.');
  });
  it('Qd2: the queen only trades itself off (…Qxd2 Nxd2), so it does not get away (control)', () => {
    expect(tries.some((x) => x.uci === 'd1d2' && x.claim.kind === 'lets-escape')).toBe(false);
  });
});
