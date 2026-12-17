// v6b F30 (Sicilian line board after Bxf5): no "convert by trading" while the
// side behind threatens mate (Qxh7 mate next, mate in four at best).
import { describe, it, expect } from 'vitest';
import { situationLessons } from './situationLesson';

describe('convert advice waits while they mate', () => {
  it('four points up, their Qxh7 mate threatened: no far-ahead-convert', () => {
    const ls = situationLessons('bnBr1rk1/5p1p/1pqb3Q/4pp2/P3P3/7P/2P2PP1/R2R2K1 w - - 0 26', 'Bxf5');
    expect(ls.some((l) => l.id === 'far-ahead-convert')).toBe(false);
  });
  it('control: without their queen on h6 the convert advice stands', () => {
    const ls = situationLessons('bnBr1rk1/5p1p/1pqb4/4pp2/P3P3/7P/2P2PP1/R2R2KQ w - - 0 26'.replace('R2R2KQ', 'R2R1QK1'), 'Bxf5');
    expect(ls.some((l) => l.id === 'far-ahead-convert')).toBe(true);
  });
});

// v6b merge, F30 again (the line board after …gxf5): White mates in five on the
// read — deeper than the lesson's own three-move search — so no convert advice.
import { readBoardAll } from './boardComputers';
describe('the read decides a deep mate for the side behind', () => {
  const BEFORE = 'bnBr1rk1/5p1p/1pqb2pQ/4pN2/P3P3/7P/2P2PP1/R2R2K1 b - - 1 25';
  const say = (mate: number | null): string[] => readBoardAll('situationLesson', { fenBefore: BEFORE, san: 'gxf5', student: 'b', history: [], lines: [{ evaluation: mate ? 0 : -400, mate, moves: ['c8f5', 'f8e8'] }] } as never).map((f) => f.text);
  it('…gxf5 with White mating in five: no "convert by trading"', () => {
    expect(say(5).some((t) => /convert by trading/.test(t))).toBe(false);
  });
  it('control: a plain read keeps the convert advice', () => {
    expect(say(null).some((t) => /convert by trading/.test(t))).toBe(true);
  });
});
