// A middlegame king step is explained by the checks it leaves behind, when it leaves some.
import { describe, it, expect } from 'vitest';
import { buildReviewMoveTeaching } from './reviewMoveTeaching';

describe('the king steps out of the checks', () => {
  it('Kf1: the checks from g3, g4 and g5 no longer reach the king', () => {
    expect(buildReviewMoveTeaching('5rk1/p1p3p1/3p3p/2pP3r/2P2p1q/5Q1N/P1P2PK1/4R2R w - - 0 26', 'Kf1', true))
      .toBe('The king steps out of the checks: on g2 it could be checked from g3, g4 and g5, and on f1 none of those reaches it.');
  });
  it('a king step that leaves no checks behind keeps the general words', () => {
    // their queen stands on a5, far from the king: nothing could check on g2
    const t = buildReviewMoveTeaching('5rk1/p1p3p1/3p3p/q1pP3r/2P2p2/5Q1N/P1P2PK1/4R2R w - - 0 26', 'Kf1', true) ?? '';
    expect(t).not.toMatch(/out of the checks/);
  });
});
