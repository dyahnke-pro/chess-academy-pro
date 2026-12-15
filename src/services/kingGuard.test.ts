// A king move's guard duty (mirror -FRuDd_oXz4 list 2, #349 and #341): Kg2
// guards the rook on h1; Kf1 earlier took the king's guard from it.
import { describe, it, expect } from 'vitest';
import { kingGuard } from './squareReads';
import { renderKingGuard } from './teachingSentence';
import { readBoardAll } from './boardComputers';

const say = (fen: string, san: string): string | null => {
  const k = kingGuard(fen, san);
  return k ? renderKingGuard({ mine: true, to: k.to, gains: k.gains, loses: k.loses, thins: k.thins }, san) : null;
};

describe('what a king move guards and what it leaves', () => {
  it('34.Kg2: the rook on h1 gets its guard', () => {
    expect(say('5k2/p1p2r2/3p3p/2pP4/2P1rpR1/7N/P1P2P2/5K1R w - - 1 34', 'Kg2'))
      .toBe('Kg2 also guards your rook on h1: from g2 the king covers it, and nothing did before.');
  });
  it('26.Kf1: the queen on f3 loses its guard (the rook on h1 is now covered by the queen along the diagonal the king left)', () => {
    // (build 6: the sentence now goes on to the rook on h1, left with the queen as its one guard — asserted in full below)
    expect(say('5rk1/p1p3p1/3p3p/2pP3r/2P2p1q/5Q1N/P1P2PK1/4R2R w - - 0 26', 'Kf1'))
      .toContain('Kf1 takes the king away from your queen on f3, which the king guarded: it has no guard now.');
  });
  it('a king step that changes no guard says nothing', () => {
    expect(say('5k2/p1p2r2/3p3p/2pP4/2P1rpR1/7N/P1P2P2/5K1R w - - 1 34', 'Ke1')).toBeNull();
  });
  it('a guard the king walks in front of: the piece behind is cut off', () => {
    // rooks on a1 and h1, king g2 guarding h1; Kg1 blocks the a1 rook's line and still touches h1: no loss
    expect(say('6k1/8/8/8/8/8/6K1/R6R w - - 0 1', 'Kg1')).toBeNull();
    // Kf1: the king lets go of h1 and stands between the rooks
    expect(say('6k1/8/8/8/8/8/6K1/R6R w - - 0 1', 'Kf1')).toBe('Kf1 takes the king away from your rook on h1, which the king guarded: it has no guard now. On f1 the king also stands between your rook on a1 and h1.');
  });
});

describe('the king leaves a piece with one guard while a slider looks at it (#341)', () => {
  it('Kf1: the queen is left loose and the rook on h1 is held by the queen alone', () => {
    expect(say('5rk1/p1p3p1/3p3p/2pP3r/2P2p1q/5Q1N/P1P2PK1/4R2R w - - 0 26', 'Kf1')).toBe('Kf1 takes the king away from your queen on f3, which the king guarded: it has no guard now. It also leaves your rook on h1 with one guard, the queen on f3: the king covered it from where it stood, and their queen on h4 looks at it through the knight on h3.');
  });
  it('not said when no enemy piece looks at the rook (their queen and rook off the h-file)', () => {
    expect(say('5rk1/p1p3p1/3p3p/2pP2r1/2P2pq1/5Q1N/P1P2PK1/4R2R w - - 0 26', 'Kf1') ?? '').not.toMatch(/with one guard/);
  });
  it('not said when only a pawn stands on the line (a wall, not a screen)', () => {
    expect(say('3r4/3rn1pp/3pk3/1p2p3/1B2P3/1P5P/5PP1/2RR2K1 b - - 3 26', 'Kf7') ?? '').not.toMatch(/with one guard/);
  });
});
