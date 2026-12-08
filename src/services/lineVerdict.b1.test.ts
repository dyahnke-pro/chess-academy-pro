// Row 1 (line verdict) on real benchmark boards — engine lines are the stored
// depth-12 reads (data/danya-build-benchmark/reads.jsonl).
import { describe, it, expect } from 'vitest';
import { lineComesTo, lineGoesDry } from './evalWords';
import { renderLineGoesDry } from './teachingSentence';

describe('lineComesTo — a zwischenzug does not settle the trade', () => {
  it('26ZXZEiudhA 22…Nc3: gxf4 Nxd1, Ne5 …Nd5, Rxd1 — White a knight up', () => {
    const fen = 'r2rb1k1/2p1n1pp/pp2R3/3n1p2/P2P1qN1/1P1B1NPP/2P2P2/R2Q2K1 b - - 0 23';
    // board after 23.g3 is not this one; use the board after …Nc3 (White to move)
    const after = 'r2rb1k1/2p1n1pp/pp2R3/5p2/P2P1qN1/1PnB1NPP/2P2P2/R2Q2K1 w - - 1 24';
    void fen;
    const lc = lineComesTo(after, { evaluation: 487, mate: null, moves: ['g3f4', 'c3d1', 'g4e5', 'e7d5', 'a1d1', 'd5f4', 'e6e7', 'e8h5', 'e7c7', 'b6b5'] }, 'c3');
    expect(lc).not.toBeNull();
    expect(lc!.sans.slice(0, 5)).toEqual(['gxf4', 'Nxd1', 'Nge5', 'Nd5', 'Rxd1']);
    expect(lc!.edgeEnd).toBeGreaterThanOrEqual(3);
  });
});

describe('lineGoesDry — trades that change nothing but the piece count', () => {
  const fen = 'r1bqk2r/pppp1ppp/2n2n2/8/1bBPP3/5N2/PP1B1PPP/RN1QK2R b KQkq - 2 7';
  it('1671V8LrEwk 7…Bxd2+ Nbxd2 …d5 exd5 …Nxd5: dry and level', () => {
    const ld = lineGoesDry(fen, 'Bxd2+', { evaluation: 0, mate: null, moves: ['b1d2', 'd7d5', 'e4d5', 'f6d5', 'd1b3', 'c6a5', 'b3a4', 'a5c6'] });
    expect(ld).not.toBeNull();
    expect(ld!.sans).toEqual(['Bxd2+', 'Nbxd2', 'd5', 'exd5', 'Nxd5']);
    const text = renderLineGoesDry({ sans: ld!.sans, first: 'you', fenStart: fen });
    expect(text).toMatch(/dry, level|nothing is left to play for/);
  });
  it('not when the engine sees an edge', () => {
    expect(lineGoesDry(fen, 'Bxd2+', { evaluation: 90, mate: null, moves: ['b1d2', 'd7d5', 'e4d5', 'f6d5', 'd1b3', 'c6a5', 'b3a4', 'a5c6'] })).toBeNull();
  });
  it('not for a quiet move', () => {
    expect(lineGoesDry(fen, 'O-O', { evaluation: 0, mate: null, moves: ['b1c3', 'd7d6'] })).toBeNull();
  });
});
