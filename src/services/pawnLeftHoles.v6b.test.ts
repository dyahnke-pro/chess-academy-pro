// v6b F18 (Sicilian, ply 73 board after Rb1): the fianchetto is advised only
// where the bishop can stand — never onto a square a cheaper piece just takes.
import { describe, it, expect } from 'vitest';
import { findPawnLeftHoles } from './positionReadingService';

describe('the fianchetto fix needs a safe home square', () => {
  it('no …Bb7 fix when their knight on d6 takes an unguarded bishop on b7', () => {
    const h = findPawnLeftHoles('r4n2/4kpp1/1pbN2p1/2b1p3/P3P1P1/2PR1P1P/6K1/1R6 b - - 10 37').find((x) => x.side === 'b' && x.file === 'b');
    expect(h?.fix ?? null).toBeNull();
  });
  it('control: the same board without the knight on d6 keeps the …Bb7 fix', () => {
    const h = findPawnLeftHoles('r4n2/4kpp1/1pb3p1/2b1p3/P3P1P1/2PR1P1P/6K1/1R6 b - - 10 37').find((x) => x.side === 'b' && x.file === 'b');
    expect(h?.fix?.route).toEqual(['b7']);
  });
});
