// Mirror PmStO-m1Eu4 #95: after …e5 both the b7 bishop and the f6 knight watch d5.
import { describe, it, expect } from 'vitest';
import { outpostWatch } from './squareReads';
import { renderOutpostWatch } from './teachingSentence';

describe('every piece that watches the outpost is named (#95)', () => {
  it('…e5: the bishop on b7 and the knight on f6 keep watch on d5', () => {
    const r = outpostWatch('3r1rk1/1bqnbppp/pp1p1n2/4p1B1/P1NQP3/2N4P/1PP2PP1/R2R1BK1 w - - 0 15', 'w');
    expect(r?.square).toBe('d5');
    const t = renderOutpostWatch({ mine: false, knight: r!.knight, square: r!.square, pawn: r!.pawn, watcher: r!.watcher, alsoWatch: r!.alsoWatch }, 'k');
    expect(t).toContain('Your bishop on b7 and knight on f6 keep watch on d5, but a trade there brings their pawn from e4 to d5 instead.');
  });
  it('with the f6 knight gone only the bishop is named', () => {
    const r = outpostWatch('3r1rk1/1bqnbppp/pp1p4/4p1B1/P1NQP3/2N4P/1PP2PP1/R2R1BK1 w - - 0 15', 'w');
    expect(r?.alsoWatch).toEqual([]);
  });
});
