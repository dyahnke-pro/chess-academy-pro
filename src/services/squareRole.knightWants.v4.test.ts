// The square their knight wants (mirror 26ZXZEiudhA #129/#131): …c5 covers d4,
// which both the knight on b3 and the rook on d5 reach — the knight is the one
// kept off it. Control: with no knight near, the rook is named.
import { describe, it, expect } from 'vitest';
import { buildReviewMoveTeachingFact } from './reviewMoveTeaching';

describe('the piece that wants a square most leads', () => {
  it('…c5 keeps their knight off d4', () => {
    const f = buildReviewMoveTeachingFact('r5k1/2p1p3/1p3bpp/p2R1b2/5r2/1NP2P1P/PP4P1/2K4R b - - 0 20', 'c5', true);
    expect(f?.text).toMatch(/d4, keeping their knight off it/);
  });
  it('control: no knight — the rook is named', () => {
    const f = buildReviewMoveTeachingFact('r5k1/2p1p3/1p3bpp/p2R1b2/5r2/2P2P1P/PP4P1/2K4R b - - 0 20', 'c5', true);
    expect(f?.text ?? '').not.toMatch(/knight/);
  });
});
