// Row 1 (line verdict) on real benchmark boards — engine lines are the stored
// depth-12 reads (data/danya-build-benchmark/reads.jsonl).
import { describe, it, expect } from 'vitest';
import { lineComesTo, lineGoesDry, moveTradesLeave } from './evalWords';
import { renderLineGoesDry, renderMoveTradesLeave } from './teachingSentence';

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
    expect(text).toMatch(/dry/);
  });
  it('not when the engine sees an edge', () => {
    expect(lineGoesDry(fen, 'Bxd2+', { evaluation: 90, mate: null, moves: ['b1d2', 'd7d5', 'e4d5', 'f6d5', 'd1b3', 'c6a5', 'b3a4', 'a5c6'] })).toBeNull();
  });
  it('not for a quiet move', () => {
    expect(lineGoesDry(fen, 'O-O', { evaluation: 0, mate: null, moves: ['b1c3', 'd7d6'] })).toBeNull();
  });
});

describe('moveTradesLeave — what the count does not show', () => {
  it('26ZXZEiudhA 7.Bxf7+ Rxf7 Nxe4: level, but Black gets the bishop pair and the f-file', () => {
    const fen = 'rnbq1rk1/ppp1ppbp/3p2p1/8/2BPn3/2N2N1P/PPP2PP1/R1BQK2R w KQ - 0 7';
    const tl = moveTradesLeave(fen, 'Bxf7+', { evaluation: 10, mate: null, moves: ['f8f7', 'c3e4', 'd6d5', 'e4g3', 'b8c6', 'e1g1', 'e7e5', 'd4e5'] });
    expect(tl).not.toBeNull();
    expect(tl!.sans).toEqual(['Bxf7+', 'Rxf7', 'Nxe4']);
    expect(tl!.edgeEnd).toBe(0);
    expect(tl!.gifts).toEqual([{ kind: 'bishop-pair', side: 'b' }, { kind: 'half-open-file', side: 'b', file: 'f', rook: 'f7' }]);
    const text = renderMoveTradesLeave({ sans: tl!.sans, first: 'you', fenStart: fen, edgeEnd: 0, gifts: [{ kind: 'bishop-pair', mine: false }, { kind: 'half-open-file', mine: false, file: 'f', rook: 'f7' }] });
    expect(text).toMatch(/they get the bishop pair and their rook on f7 gets the half-open f-file/);
  });
  it('the dry line hands nothing over', () => {
    expect(moveTradesLeave('r1bqk2r/pppp1ppp/2n2n2/8/1bBPP3/5N2/PP1B1PPP/RN1QK2R b KQkq - 2 7', 'Bxd2+', { evaluation: 0, mate: null, moves: ['b1d2', 'd7d5', 'e4d5', 'f6d5', 'd1b3', 'c6a5', 'b3a4', 'a5c6'] })).toBeNull();
  });
});
