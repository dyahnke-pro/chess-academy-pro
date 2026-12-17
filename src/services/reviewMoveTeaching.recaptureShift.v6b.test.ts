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

describe('the file read names the loose unit behind the one it hits (v6b #45)', () => {
  it('…Qc7 presses at the knight on c3, and the c2 pawn behind it has no guard', () => {
    const f = buildReviewMoveTeachingFact('r1bq1rk1/pp1nbppp/3ppn2/1B6/P2QP3/2N2N2/1PP2PPP/R1BR2K1 b - - 2 9', 'Qc7', true, null);
    expect(f?.text).toBe('Your queen presses down the half-open c-file at their knight on c3. Behind it, their pawn on c2 has no guard: if the knight leaves c3, the pawn hangs.');
  });
  it('control: with c2 guarded (queen on d2) nothing is said behind the knight', () => {
    const f = buildReviewMoveTeachingFact('r1bq1rk1/pp1nbppp/3ppn2/1B6/P3P3/2N2N2/1PPQ1PPP/R1BR2K1 b - - 2 9', 'Qc7', true, null);
    expect(f?.text ?? '').not.toMatch(/Behind it/);
  });
});
