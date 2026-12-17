// v6b #202 (Sicilian ply 73): …Bxd6 Rxb6 — the capture on b6 also hits the
// bishop on c6, and …Rc8 covers it.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = 'r4n2/4kpp1/1pbN2p1/2b1p3/P3P1P1/2PR1P1P/6K1/1R6 b - - 10 37';

describe('the reply that grabs and hits, and the cover', () => {
  it('…Bxd6 Rxb6 …Rc8: the capture on b6 hits the bishop on c6, …Rc8 covers it', () => {
    const t = said(FEN, [[-526, ['f8e6', 'g2g3', 'c5d6', 'b1b6']], [-524, ['c5d6', 'b1b6', 'a8c8', 'd3d1', 'f8e6']]], 'b');
    expect(t).toContain('If …Bxd6 Rxb6, the capture on b6 also hits your bishop on c6, and …Rc8 covers it.');
  });
  it('control: when the next move does not cover it (…Ne6), nothing is said', () => {
    const t = said(FEN, [[-526, ['f8e6', 'g2g3', 'c5d6', 'b1b6']], [-524, ['c5d6', 'b1b6', 'f8e6', 'd3d1', 'a8c8']]], 'b');
    expect(t.some((x) => /capture on b6 also hits/.test(x))).toBe(false);
  });
});
