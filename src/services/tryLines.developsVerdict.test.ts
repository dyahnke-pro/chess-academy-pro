// A sound developing move is said with its job (video 4 game 1: …Bf5 is the
// engine's choice because it develops the bishop off c8).
import { agreeing } from '../test/agreeingRead';
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null, confirm: agreeing(lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves }))) })
    .map((t) => renderTryLine(t, 'b', 1)).filter((x): x is string => !!x);

const FEN = 'r1b3k1/p1p1p1b1/1pnq2pp/3p4/3P1r2/1NPQ1N1P/PP3PP1/2KR3R b - - 1 14';
const BF5: [number, string[]] = [-564, ['c8f5', 'd3e3', 'f4e4', 'e3d3', 'a7a5', 'd3b5', 'a5a4', 'b3d2']];
const A5: [number, string[]] = [-515, ['a7a5', 'b3d2', 'f4f8', 'g2g4', 'a5a4', 'd1e1', 'c8d7', 'f3h4']];
const RF6: [number, string[]] = [-514, ['f4f6', 'd1e1', 'c8f5', 'd3e3', 'a8f8', 'f3e5', 'f5c8', 'g2g3']];

describe('the engine\'s choice, said with its job', () => {
  it('…Bf5: the engine\'s own choice, and it develops the bishop', () => {
    expect(said(FEN, [BF5, A5, RF6])).toContain("…Bf5 is the engine's own choice here: it develops your bishop to f5, and you stay winning.");
  });
  it('control: …a5 as the best move develops nothing — the plain verdict', () => {
    const t = said(FEN, [[-600, A5[1]], BF5, RF6]);
    expect(t).toContain("…a5 is the engine's own choice here, and you stay winning.");
    expect(t.some((x) => /…a5 is the engine's own choice here: it develops/.test(x))).toBe(false);
  });
});
