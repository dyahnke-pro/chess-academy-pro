// The knight's road to a pawn no pawn guards (mirror -FRuDd_oXz4 #250): after
// …Nh8 f3 …f5 their knight comes round by f7 to g5 and presses on f3.
import { describe, it, expect } from 'vitest';
import { situationLessons } from './situationLesson';
import { renderSituationLesson } from './teachingSentence';

const roads = (fenBefore: string, san: string): string[] =>
  situationLessons(fenBefore, san).filter((l) => (l as { id: string }).id === 'knight-road').map((l) => renderSituationLesson(l, 'w', fenBefore));

describe('a knight road that ends on a weak pawn', () => {
  it('…f5 in the line …Nh8 f3: the h8 knight heads for g5 against f3', () => {
    const t = roads('r1b2rkn/p1p1qppp/1p1p4/2nPp2P/2P1P3/3BBPP1/P1P4K/R2Q1RN1 b - - 0 17', 'f5');
    expect(t).toContain('Their knight on h8 has a road to g5 through f7: no pawn can hit it there, and from g5 it presses on your pawn on f3, which no pawn guards. For now the bishop on e3 covers g5, so it is not there yet.');
  });
  it('with a pawn on g2 guarding f3 there is no weak pawn at the end of the road', () => {
    const t = roads('r1b2rkn/p1p1qppp/1p1p4/2nPp2P/2P1P3/3BBP2/P1P3PK/R2Q1RN1 b - - 0 17', 'f5');
    expect(t.some((x) => /presses on your pawn/.test(x))).toBe(false);
  });
});
