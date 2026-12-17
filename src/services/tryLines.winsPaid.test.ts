// A win that cost pieces in the line says what was paid (Danya v4 26ZXZEiudhA
// game 0: after g3, …fxg4 gxf4 …gxf3 — the queen goes for two knights).
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r2rb1k1/2p1n1pp/pp2R3/3n1p2/P2P1qN1/1P1B1NPP/2P2P2/R2Q2K1 b - - 0 23';
const reads = [
  { evaluation: 497, mate: null, moves: ['d5c3', 'g3f4', 'c3d1', 'g4e5', 'e7d5', 'a1d1', 'e8h5', 'd1e1'], earlier: null },
  { evaluation: 522, mate: null, moves: ['f5g4', 'g3f4', 'g4f3', 'd1f3', 'e8g6', 'd3c4', 'b6b5', 'c4d5'], earlier: null },
  { evaluation: 561, mate: null, moves: ['e8d7', 'g3f4', 'd7e6', 'f3g5', 'f5g4', 'g5e6', 'd8d6', 'e6g5'], earlier: null },
];

describe('what a win in a try line was paid for', () => {
  const tries = tryLines({ fen: FEN, reads, rating: 1500, played: null });
  it('…fxg4: you win their queen for two knights', () => {
    const t = tries.find((x) => x.uci === 'f5g4' && x.claim.kind === 'wins');
    expect(t && renderTryLine(t, 'w', 0)).toMatch(/^If …fxg4 gxf4 …gxf3 Qxf3, you win their queen on f4 for two knights and come out 4 pawns' worth up\./);
  });
  it('…Bd7: the queen goes for a rook and a knight', () => {
    const t = tries.find((x) => x.uci === 'e8d7' && x.claim.kind === 'wins');
    expect(t && renderTryLine(t, 'w', 0)).toMatch(/you win their queen on f4 for a rook and a knight/);
  });
  it('nothing paid, no price said (control)', () => {
    const t = tries.find((x) => x.uci === 'f5g4' && x.claim.kind === 'wins');
    const bare = t && t.claim.kind === 'wins' ? { ...t, claim: { ...t.claim, paid: [] } } : null;
    expect(bare ? renderTryLine(bare, 'w', 0) : 'x').not.toMatch(/ for /);
  });
});
