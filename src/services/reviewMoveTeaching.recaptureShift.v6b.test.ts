// v6b F15 (Sicilian ply 46): the queen that moved is not a piece it "stops guarding".
import { describe, it, expect } from 'vitest';
import { buildReviewMoveTeachingFact } from './reviewMoveTeaching';

describe('recapture shift never names the moving queen', () => {
  it('…Qg6 is not "stops guarding the queen on g6"', () => {
    const f = buildReviewMoveTeachingFact('bnBr1rk1/5ppp/1pq5/1N2pN2/Pb2P3/6QP/2P2PP1/R2R2K1 b - - 1 23', 'Qg6', true, null);
    expect(f?.text ?? '').not.toMatch(/stops guarding the queen/i);
  });
  it('control: Qd2 leaving f3 to the g-pawn still says the shift', () => {
    // White knight f3 guarded by Qd1 and g2; Black bishop g4 hits it; Qd2 lets go.
    const f = buildReviewMoveTeachingFact('rn1qkbnr/ppp2ppp/3p4/4p3/4P1b1/2NP1N2/PPP2PPP/R1BQKB1R w KQkq - 1 5', 'Qd2', true, null);
    expect(f?.text ?? '').toMatch(/Stops guarding the knight on f3/);
  });
});
