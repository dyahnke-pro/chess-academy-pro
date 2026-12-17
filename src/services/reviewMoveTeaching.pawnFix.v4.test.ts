// The pawn a push fixes (mirror 26ZXZEiudhA #190): after Re3, …g5 leaves their
// isolated pawn on f5 with no move and no capture (…g6 is gone, f6 is held),
// a fixed target. Control: with a pawn of theirs beside it on e4 it is not
// isolated, and no fix is said.
import { describe, it, expect } from 'vitest';
import { buildReviewMoveTeachingFact } from './reviewMoveTeaching';

describe('a pawn move that fixes an isolated enemy pawn', () => {
  it('…g5 fixes the pawn on f5', () => {
    const f = buildReviewMoveTeachingFact('2r3k1/4p3/1p3bpp/3R1P2/1r6/1PP1RP1P/1K6/8 b - - 2 28', 'g5', true);
    expect(f?.text).toMatch(/Fixes their pawn on f5: it can no longer move or capture/);
  });
  it('control: a neighbour pawn on e4 — not isolated, no fix', () => {
    const f = buildReviewMoveTeachingFact('2r3k1/4p3/1p3bpp/3R1P2/1r2P3/1PP1R2P/1K6/8 b - - 2 28', 'g5', true);
    expect(f?.text ?? '').not.toMatch(/Fixes/);
  });
});
