// A capture answered by a capture of the same worth on another square: nothing is won, and why.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: string[][]): string[] =>
  tryLines({ fen, reads: lines.map((moves, i) => ({ evaluation: -25 - 30 * i, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

describe('the reply takes the pawn straight back on another square', () => {
  const BEST = ['a2a3', 'b4c3', 'b2c3', 'f6e4', 'f3e5', 'd7d5'];
  it('dxe5 …Nxe4: the guard of e4 is pinned', () => {
    const t = said('r1bqk2r/pppp1ppp/2n2n2/4p3/1b1PP3/2N2N2/PPP2PPP/R1BQKB1R w KQkq - 1 5', [BEST, ['d4e5', 'f6e4', 'a2a3', 'b4c3', 'b2c3', 'd7d5', 'c1b2', 'c8e6']]);
    expect(t).toContain('If dxe5, …Nxe4 takes a pawn straight back: your knight on c3, the guard of e4, is pinned to your king and cannot take back. So dxe5 wins nothing.');
  });
  it('not said when the knight on c3 is free to take back (their bishop is on c5, no pin)', () => {
    const t = said('r1bqk2r/pppp1ppp/2n2n2/2b1p3/3PP3/2N2N2/PPP2PPP/R1BQKB1R w KQkq - 1 5', [['d4c5'], ['d4e5', 'f6e4', 'c3e4']]);
    expect(t.some((x) => /straight back/.test(x))).toBe(false);
  });
});
