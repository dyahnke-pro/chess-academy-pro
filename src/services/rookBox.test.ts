// A king shut on its file by a rook on each neighbouring file: the two-rook ladder.
import { describe, it, expect } from 'vitest';
import { rookBoxes } from './rookBox';

describe('rookBoxes', () => {
  it('their king on f8 between your rooks on the e-file and the g-file', () => {
    const r = rookBoxes('5k2/p1p2r2/3p3p/2pP4/5NR1/8/r4PK1/4R3 w - - 0 37', 'w');
    expect(r.map((x) => x.text)).toEqual(['Their king cannot leave the f-file: your rook on e1 holds the e-file and your rook on g4 holds the g-file. That is the two-rook ladder: with the lines beside the king cut, a check along the f-file leaves it nowhere to go but along it.']);
  });
  it('not said when one neighbouring file is open to the king (the rook stands on h4)', () => {
    expect(rookBoxes('5k2/p1p2r2/3p3p/2pP4/5N1R/8/r4PK1/4R3 w - - 0 37', 'w')).toEqual([]);
  });
  it('a king on the edge with one rook beside it and a second heavy piece on the board', () => {
    const r = rookBoxes('7k/R7/8/8/8/8/8/K4R2 b - - 0 1', 'w');
    expect(r[0]?.text).toContain('your rook on a7 holds the seventh rank and the edge of the board is on the other side');
  });
  it('not said at the start of a game or with a single rook', () => {
    expect(rookBoxes('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'w')).toEqual([]);
    expect(rookBoxes('7k/6R1/8/8/8/8/8/K7 b - - 0 1', 'w')).toEqual([]);
  });
});
