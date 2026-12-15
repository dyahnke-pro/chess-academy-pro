// The exchange with no file for the rooks (mirror -FRuDd_oXz4 #218/#219: …Rxf3 in his …f5 line).
import { describe, it, expect } from 'vitest';
import { situationLessons } from './situationLesson';
import { renderSituationLesson } from './teachingSentence';

const said = (fenBefore: string, san: string): string[] =>
  situationLessons(fenBefore, san).filter((l) => l.id === 'exchange-no-files').map((l) => renderSituationLesson(l, 'w', 'k'));

describe('the exchange up with no open file', () => {
  it('the line board after …Rxf3 Qxf3 …Rf8', () => {
    const t = said('r5k1/p1p1q1pp/1p1p2n1/3Pp2n/2P3P1/4BQ1P/P1P2P1K/R4R2 b - - 0 17', 'Rf8');
    expect(t).toEqual(['You are the exchange up, but a rook needs an open file and there is none: the b- and e-files end on their pawns on b6 and e5, each guarded by a pawn. Until a file opens, your extra rook does no more than a minor piece, which is why giving the exchange can be worth it here. Their knight has f4 as well, backed by their pawn on e5: a square no pawn of yours can ever kick it from.']);
  });
  it('with the b-pawn unguarded (no a- or c-pawn) the rook has a target: silent', () => {
    expect(said('r5k1/4q1pp/1p1p2n1/3Pp2n/2P3P1/4BQ1P/P1P2P1K/R4R2 b - - 0 17', 'Rf8')).toEqual([]);
  });
  it('level material: silent', () => {
    expect(said('r5k1/p1p1q1pp/1p1p2n1/3Pp2n/2P3P1/4BQ1P/P1P2P1K/5R2 b - - 0 17', 'Rf8')).toEqual([]);
  });
  it('the knight square is not added when a pawn of yours can still kick it (your g-pawn back on g2)', () => {
    const t = said('r5k1/p1p1q1pp/1p1p2n1/3Pp2n/2P5/4BQ1P/P1P2PPK/R4R2 b - - 0 17', 'Rf8');
    expect(t.length).toBe(1);
    expect(t[0]).not.toMatch(/knight/);
  });
});
