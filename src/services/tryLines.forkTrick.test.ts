// The fork trick named as the pattern to look for (video 4 game 1: after
// …Nxe4, Nxe4 is met by …d5 hitting the knight on e4 and the bishop on c4).
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'b', 1)).filter((x): x is string => !!x);

const FEN = 'rnbq1rk1/ppp1ppbp/3p2p1/8/2BPn3/2N2N1P/PPP2PP1/R1BQK2R w KQ - 0 7';
const BXF7: [number, string[]] = [24, ['c4f7', 'f8f7', 'c3e4', 'd6d5', 'e4g3', 'b8c6', 'e1g1']];
const NXE4: [number, string[]] = [0, ['c3e4', 'd6d5', 'c4d3', 'd5e4', 'd3e4', 'c7c5', 'd4c5']];
const OO: [number, string[]] = [-112, ['e1g1', 'e4c3', 'b2c3', 'b7b6', 'f1e1', 'h7h6']];

describe('the fork trick', () => {
  it('Nxe4 …d5: the pawn hits c4 and e4, and the pattern is named', () => {
    const t = said(FEN, [BXF7, NXE4, OO]);
    expect(t.find((x) => /^If Nxe4, …d5 hits their units on/.test(x))).toMatch(/That is the fork trick to look for: when one push of your pawn would hit both their bishop on c4 and the e4 square, a capture on e4 can be met by that fork\./);
  });
  it('control: a double hit that is no recapture-then-fork names no trick', () => {
    const t = said(FEN, [BXF7, NXE4, OO]);
    expect(t.filter((x) => /fork trick/.test(x)).every((x) => /^If Nxe4/.test(x))).toBe(true);
  });
});
