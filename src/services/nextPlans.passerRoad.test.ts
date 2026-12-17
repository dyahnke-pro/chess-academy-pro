// Their passer's road (358seoKegqA, after …Qe7): nothing stands on e3, e2 or
// e1 in front of their pawn on e4 — the reason it is the danger.
import { describe, it, expect } from 'vitest';
import { passerRoadClear } from './nextPlans';
import { renderPasserRoad } from './teachingSentence';

describe('passerRoadClear', () => {
  it('the row board: e3, e2 and e1 are empty', () => {
    const fen = '3r2k1/pp2q1p1/7p/5R2/2P1p1Q1/1P4PK/P6P/8 w - - 5 34';
    expect(passerRoadClear(fen, 'e4')).toEqual(['e3', 'e2', 'e1']);
    expect(renderPasserRoad('e4', ['e3', 'e2', 'e1'])).toBe('Nothing stands in the way of their pawn on e4: e3, e2 and e1 are all empty, a clear road to queening.');
  });
  it('control: a rook on e2 blocks the road (the blockade sentence speaks instead)', () => {
    expect(passerRoadClear('3r2k1/pp2q1p1/7p/8/2P1p1Q1/1P4PK/P3R2P/8 w - - 5 34', 'e4')).toBeNull();
  });
  it('control: two pushes from queening is said by its count, not as the road', () => {
    expect(passerRoadClear('3r2k1/pp2q1p1/7p/5R2/2P3Q1/1P2p1PK/P6P/8 w - - 5 34', 'e3')).toBeNull();
  });
});
