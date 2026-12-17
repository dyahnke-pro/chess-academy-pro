// The move that seems to drop a piece, and the capture of it is refuted
// (Danya v4 26ZXZEiudhA game 1, 16…Nxe5: Qxf4 runs into …Nd3+). Reads:
// Stockfish 18 depth 12, MultiPV 5 (the bench's), saved here.
import { it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

const FEN = 'r5k1/2p1p1b1/1pnq2pp/p2pNb2/3P1r2/1NP4P/PP1Q1PP1/2KR3R b - - 1 16';
const before = [
  { evaluation: -539, mate: null, moves: ['a5a4', 'd2f4', 'a4b3', 'e5d3', 'b3a2', 'f4d6', 'e7d6', 'c1c2'] },
  { evaluation: -530, mate: null, moves: ['g7e5', 'd4e5', 'c6e5', 'g2g3', 'e5d3', 'd2d3', 'f5d3', 'd1d3', 'f4f2', 'b3d2'] },
  { evaluation: -505, mate: null, moves: ['c6e5', 'd4e5', 'g7e5', 'g2g3', 'f4f3', 'd2d5', 'd6d5', 'd1d5', 'e5d6', 'g3g4', 'd6f4', 'c1d1', 'f5e6', 'd5d4', 'g6g5'] },
];
const after = [
  { evaluation: -529, mate: null, moves: ['d4e5', 'g7e5', 'd2d5', 'd6d5', 'd1d5', 'e5d6', 'g2g3', 'f4a4', 'g3g4'] },
  { evaluation: -719, mate: null, moves: ['g2g4', 'e5f3', 'g4f5', 'f3d2', 'd1d2', 'a5a4'] },
  { evaluation: -724, mate: null, moves: ['d2f4', 'e5d3', 'd1d3', 'd6f4', 'd3d2', 'f4e4', 'c1d1', 'e4g2', 'h1e1'] },
];
const run = (a: typeof after) => habitMoments({ fenBefore: FEN, san: 'Nxe5', history: [], student: 'b', before, after: a, every: null, clock: null } as never);

it('…Nxe5 seems to drop the rook on f4, yet Qxf4 runs into …Nd3+', () => {
  const m = run(after).find((x) => x.kind === 'looks-impossible');
  expect(m).toMatchObject({ take: 'Qxf4', refute: 'Nd3+', piece: { square: 'f4', piece: 'r' } });
  expect(renderHabitMoment(m!, '…Nxe5', 'k')).toMatch(/your rook on f4 to Qxf4, yet Qxf4 runs into/);
});

it('when the capture is their best, nothing is said (control)', () => {
  const sound = [{ ...after[2], evaluation: -500 }, after[0]];
  expect(run(sound).some((x) => x.kind === 'looks-impossible')).toBe(false);
});
