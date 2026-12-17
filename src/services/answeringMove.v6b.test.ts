// v6b F6 (Sicilian ply 38): a counter-attack is an answer too — after …Nb8,
// Ncb5 hits the queen, so Qd3 is not the one answer for the bishop on a6.
import { describe, it, expect } from 'vitest';
import { answeringMove } from './answeringMove';

describe('the one answer counts counter-threats', () => {
  it('no "one answer" for the bishop on a6 when Ncb5 hits the queen on c7', () => {
    expect(answeringMove('bn1r1rk1/2q2ppp/Bp1N1b2/4p3/PP2P3/2N1Q2P/2P2PP1/R2R2K1 w - - 1 20')).toBeNull();
  });
  // control: threatComputers.realGame.test.ts — only Bxd2 saves the queen on f3 (Caro), still found.
});
