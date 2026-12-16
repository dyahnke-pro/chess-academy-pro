// A perpetual inside a line is not said for the side that is winning anyway
// (Danya v4 26ZXZEiudhA game 1, 39…h1=Q: Black is a queen up and mates in the
// engine's lines; "that is a perpetual check" for Black would offer a draw).
// Reads: Stockfish 18 depth 12, MultiPV 5, saved here.
import { it, expect } from 'vitest';
import { readBoardAll } from './boardComputers';

const FEN = '6k1/4p3/8/5Pp1/1P6/5P2/1R1K3p/2r5 b - - 2 39';
const replies = [
  { cp: -3723, mate: null, moves: ['d2e3', 'c1c3', 'e3d4', 'h1f3', 'b2b3', 'c3b3', 'd4c5', 'f3c3', 'c5d5', 'c3b4'] },
  { cp: 0, mate: -9, moves: ['f3f4', 'g5f4', 'd2d3', 'h1d1', 'b2d2', 'd1b3', 'd3e4', 'b3e3', 'e4d5', 'e3d2', 'd5e4'] },
  { cp: 0, mate: -8, moves: ['b2b3', 'h1d1', 'd2e3', 'd1b3', 'e3e4', 'b3b4', 'e4e3', 'c1c3', 'e3f2', 'c3c2', 'f2e3', 'b4f4', 'e3d3', 'f4c4', 'd3e3'] },
  { cp: 0, mate: -8, moves: ['f5f6', 'h1d1', 'd2e3', 'c1c3', 'e3e4', 'd1f3', 'e4e5', 'f3f4', 'e5e6', 'f4f6', 'e6d5', 'f6f5', 'd5d4', 'c3d3', 'd4c4'] },
];

it('a queen up and mating, the checks are not called a perpetual', () => {
  const texts = readBoardAll('perpetualCheck', { fenBefore: FEN, san: 'h1=Q', student: 'b', replies, tries: [] } as never).map((f) => (f as { text: string }).text);
  expect(texts.filter((t) => /perpetual/.test(t))).toEqual([]);
}, 90_000);
