// THE ENGINE'S PREFERENCE IS NAMED ONLY WHEN ITS READ SINGLES IT OUT (danya
// v5b-3 F-ply29): g3 on this board was called "a sound practical choice,
// though the engine prefers Ne5 by about half a pawn" off a depth-12 read
// where Ne4 sat 0.13 behind Ne5 — at depth 18 neither is the engine's move
// (Bd3 -0.35, Ne5 -0.60, g3 -0.74).
import { describe, it, expect } from 'vitest';
import { moveVerdictOf, type EvalLine } from './evalWords';

const FEN = 'r4rk1/pp1bq1p1/2n1p2p/2p4n/2P5/2N2N2/PP2BPPP/R2Q1RK1 w - - 0 15';
const line = (uci: string, cp: number, ownBoard = false): EvalLine => ({ evaluation: cp, mate: null, moves: [uci], ...(ownBoard ? { ownBoard } : {}) });
const after: EvalLine[] = [{ evaluation: -99, mate: null, moves: ['a8d8'] }];

describe('moveVerdictOf: no practical grade when the read does not single out its move', () => {
  it('the row board: Ne5 and Ne4 inside one expected score — no grade for g3', () => {
    const before = [line('f3e5', -54), line('g2g3', -99, true), line('c3e4', -67), line('e2d3', -87)];
    expect(moveVerdictOf(FEN, 'g3', before, after)).toBeNull();
  });

  it('control: a top move clear of the rest is still named', () => {
    const before = [line('f3e5', -54), line('g2g3', -99, true), line('e2d3', -110)];
    const v = moveVerdictOf(FEN, 'g3', before, after);
    expect(v?.grade).toBe('practical');
    expect(v?.bestSan).toBe('Ne5');
  });
});
