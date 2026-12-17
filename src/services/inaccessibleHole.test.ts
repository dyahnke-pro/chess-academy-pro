import { describe, expect, it } from 'vitest';
import { inaccessibleHole } from './inaccessibleHole';

// Danya, "Weak Squares, Who Cares?" (audit-reports/danya-havecheck).
const F4 = '3rr1k1/1p3np1/p1p1pq1p/2Pp1p2/PP1P4/3QPPBP/6PK/2RR4 w - - 0 27'; // 27.f4: e4 weak, Black needs eight moves to get a knight there; f4 stops ...e5
const E4 = '1r3rk1/1pp1npp1/p3qn1p/1Pp1p3/P1P5/2NPPNP1/5PKP/1R1Q1R2 w - - 0 19'; // 19.e4: d4 weak, "partial inaccessibility"

describe('inaccessibleHole', () => {
  it('27.f4: e4 is weak but no black knight or bishop has a road there, and ...e5 is stopped', () => {
    const r = inaccessibleHole(F4, 'f4', 'w');
    expect(r?.hole).toBe('e4');
    expect(r?.moves).toBeNull();
    expect(r?.stops).toEqual([{ pawn: 'e6', to: 'e5' }]);
    expect(r?.text).toContain('Your pawn move leaves a weak square on e4');
    expect(r?.text).toContain('stops their e-pawn reaching e5');
  });
  it('19.e4: d4 is weak but their nearest minor needs six moves', () => {
    const r = inaccessibleHole(E4, 'e4', 'w');
    expect(r?.hole).toBe('d4');
    expect(r?.moves).toBe(6);
    expect(inaccessibleHole(E4, 'e4', 'b')?.text).toContain('Their pawn move leaves a weak square on d4');
  });
  it('stays silent when their knight reaches the hole at once', () => {
    expect(inaccessibleHole('4k3/8/3n4/8/8/5P2/6P1/4K3 w - - 0 1', 'f4', 'w')).toBeNull();
  });
  it('stays silent with no minor pieces, and on a move that leaves no hole', () => {
    expect(inaccessibleHole('4k3/r7/8/8/8/5P2/6P1/4K2R w - - 0 1', 'f4', 'w')).toBeNull();
    expect(inaccessibleHole(F4, 'Qe2', 'w')).toBeNull();
  });
});

describe('inaccessibleHole: the rim hole beside the central one', () => {
  // g3 with the g-pawn gone leaves f3 and h3; their bishop on d7 and knight on h5 need four moves to reach h3.
  const G3 = 'r4rk1/pp1bq1p1/2n1p2p/2p4n/2P5/2N2N2/PP2BPPP/R2Q1RK1 w - - 0 15';
  it('names h3 with f3 and says neither can be reached soon', () => {
    const r = inaccessibleHole(G3, 'g3', 'w');
    expect(r?.holes).toEqual(['f3', 'h3']);
    expect(r?.moves).toBe(4);
    expect(r?.text).toBe('Your pawn move leaves weak squares on f3 and h3 in your camp, but their knights and bishops need at least four moves to reach either, so they do not matter.');
  });
  it('control: with your own pawn already on h3 only f3 is named', () => {
    const r = inaccessibleHole('r1b2rk1/p1p1qppp/1p1p2n1/3Pp2n/2P1P3/3BBN1P/P1P2PPK/R2Q1R2 w - - 4 13', 'g3', 'w');
    expect(r?.holes).toEqual(['f3']);
    expect(r?.text).toContain('a weak square on f3');
  });
  it('control: a rim hole their knight reaches at once is not called harmless', () => {
    // their knight on f4 lands on h3 in one move: only the central f3 is named
    const r = inaccessibleHole('4k3/8/8/8/5n2/8/5PP1/4K3 w - - 0 1', 'g3', 'w');
    expect(r?.holes ?? []).not.toContain('h3');
  });
});

describe('inaccessibleHole: a rim hole far from the king is left out', () => {
  it('b6 with the king on g8: only c6 is named, not a6', () => {
    const r = inaccessibleHole('r1bq1rk1/ppp2ppp/3p1nn1/3Pp3/2P1P3/3B1N1P/P1P2PP1/R1BQ1RK1 b - - 0 10', 'b6', 'w');
    expect(r?.holes).toEqual(['c6']);
  });
});
