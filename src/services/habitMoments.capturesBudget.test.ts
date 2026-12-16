// Several captures on the board, and the student's capture works: go through
// each one (Danya v4 26ZXZEiudhA game 1, 16…Nxe5). Reads: Stockfish 18
// depth 12, MultiPV 5 (the bench's), saved here.
import { it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

const FEN = 'r5k1/2p1p1b1/1pnq2pp/p2pNb2/3P1r2/1NP4P/PP1Q1PP1/2KR3R b - - 1 16';
const before = [
  { evaluation: -539, mate: null, moves: ['a5a4', 'd2f4', 'a4b3', 'e5d3', 'b3a2', 'f4d6', 'e7d6', 'c1c2'] },
  { evaluation: -530, mate: null, moves: ['g7e5', 'd4e5', 'c6e5', 'g2g3', 'e5d3', 'd2d3', 'f5d3', 'd1d3', 'f4f2', 'b3d2'] },
  { evaluation: -505, mate: null, moves: ['c6e5', 'd4e5', 'g7e5', 'g2g3', 'f4f3', 'd2d5', 'd6d5', 'd1d5', 'e5d6', 'g3g4', 'd6f4', 'c1d1', 'f5e6', 'd5d4', 'g6g5'] },
  { evaluation: -474, mate: null, moves: ['f4h4', 'g2g4', 'a5a4', 'g4f5', 'a4b3', 'c1b1', 'b3a2', 'b1a1', 'g6f5', 'd1c1'] },
  { evaluation: -466, mate: null, moves: ['g6g5', 'g2g3', 'f4e4', 'f2f3', 'e4e5', 'd4e5', 'c6e5', 'd2d5', 'd6d5', 'd1d5', 'c7c6', 'd5d2', 'f5g6'] },
];
const run = (san: string) => habitMoments({ fenBefore: FEN, san, history: [], student: 'b', before, after: [], every: null, clock: null } as never);

it('…Nxe5 on a loaded board: go through each capture, and this one works', () => {
  const m = run('Nxe5').find((x) => x.kind === 'think-budget' && x.band === 'captures');
  expect(m).toBeDefined();
  expect(renderHabitMoment(m!, 'Nxe5', 'k')).toMatch(/captures are on the board for the two sides: go through each one/);
});

it('a quiet move on the same board says no capture habit (control)', () => {
  expect(run('a4').some((x) => x.kind === 'think-budget' && x.band === 'captures')).toBe(false);
});

it('their knight only moved to e5 (no capture): taking it is no take-back, the habit still speaks', () => {
  const r = habitMoments({ fenBefore: FEN, san: 'Nxe5', history: ['Rhg1', 'Ne5'], student: 'b', before, after: [], every: null, clock: null } as never);
  expect(r.some((x) => x.kind === 'think-budget' && x.band === 'captures')).toBe(true);
});

it('a take-back on the square their capture landed on says no capture habit (control)', () => {
  const r = habitMoments({ fenBefore: FEN, san: 'Nxe5', history: ['Rhg1', 'Nxe5'], student: 'b', before, after: [], every: null, clock: null } as never);
  expect(r.some((x) => x.kind === 'think-budget' && x.band === 'captures')).toBe(false);
});
