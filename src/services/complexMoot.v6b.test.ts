// v6b F29 (Sicilian line board): "…g6 weakens the dark squares, and it does
// not matter yet" is false when their queen uses h6 to mate.
import { describe, it, expect } from 'vitest';
import { complexMoot } from './complexMoot';

describe('a weakened colour matters when a piece mates through it', () => {
  it('…g6 with their queen on g5 and knight on f5: not moot (Qh6, Qg7 mate)', () => {
    expect(complexMoot('bnBr1rk1/5ppp/1pqb4/4pNQ1/P3P3/7P/2P2PP1/R2R2K1 b - - 1 24', 'g6')).toBeNull();
  });
  it('control: with their queen on b3 the weakness does not matter yet', () => {
    expect(complexMoot('bnBr1rk1/5ppp/1pqb4/4pN2/P3P3/1Q5P/2P2PP1/R2R2K1 b - - 1 24', 'g6')).toMatchObject({ colour: 'dark' });
  });
});
