// Builder 21 (video 1671V8LrEwk ply 32): the bishop is said on the holes it bears on.
import { describe, it, expect } from 'vitest';
import { findPawnLeftHoles } from './positionReadingService';
import { renderPawnLeftHoles } from './teachingSentence';

describe('pawn-left holes name the squares the bishop reaches', () => {
  it('after …b6 the f1 bishop reaches a6, not c6', () => {
    const h = findPawnLeftHoles('r4rk1/p1p2ppp/1pn1bq2/3p4/8/P1P2N2/5PPP/1R1QRBK1 w - - 0 17').find((x) => x.side === 'b' && x.file === 'b');
    expect(h?.hit).toEqual(['a6']);
    for (const stem of [0, 1]) {
      const t = renderPawnLeftHoles(h!, 'b', stem);
      expect(t).not.toMatch(/on them/);
      expect(t).toMatch(/on a6\.$/);
    }
  });
});
