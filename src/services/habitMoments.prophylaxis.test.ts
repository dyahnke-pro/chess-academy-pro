// A pawn move that takes away their answer to the plan (Danya v4 26ZXZEiudhA
// game 1, 20…c5: after …Ra4 the knight answers Nd4; c5 covers d4). Reads:
// Stockfish 18 depth 12, MultiPV 5 (the bench's), and …c5 on its own at
// depth 16, saved here.
import { it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

const FEN = 'r5k1/2p1p3/1p3bpp/p2R1b2/5r2/1NP2P1P/PP4P1/2K4R b - - 0 20';
const before = [
  { evaluation: -543, mate: null, moves: ['f5e6', 'd5d1', 'e6b3', 'a2b3', 'a5a4', 'c1b1'] },
  { evaluation: -542, mate: null, moves: ['f6g5', 'b3d2', 'f5e6', 'd5e5', 'f4f6', 'h1e1', 'e6f7', 'e5e4', 'g5d2', 'c1d2'] },
  { evaluation: -542, mate: null, moves: ['c7c6', 'd5d1', 'f6g5', 'b3d2', 'a8d8', 'g2g3', 'f4f3', 'g3g4', 'f3f2', 'g4f5'] },
  { evaluation: -525, mate: null, moves: ['f4a4', 'b3d4', 'f6d4', 'c3d4', 'a4a2', 'd5f5', 'a2a1', 'c1c2', 'a1h1', 'f5e5', 'g8f7'] },
  { evaluation: -507, mate: null, moves: ['f4c4', 'h1e1', 'a5a4', 'b3d4', 'a4a3', 'g2g4', 'c7c6', 'd4f5', 'c6d5'] },
  { evaluation: -485, mate: null, moves: ['c7c5', 'h1e1', 'f6h4', 'e1e3', 'a8f8', 'b3d2', 'f5c8', 'd2e4', 'f4f7', 'e3d3', 'g8g7'] },
];
const run = (san: string) => habitMoments({ fenBefore: FEN, san, history: [], student: 'b', before, after: [], every: null, clock: null } as never);

it('…c5 takes d4 from the knight on b3, their answer to …Ra4', () => {
  const m = run('c5').find((x) => x.kind === 'prophylaxis');
  expect(m).toMatchObject({ square: 'd4', piece: { square: 'b3', piece: 'n' }, reply: 'Nd4' });
  expect(renderHabitMoment(m!, '…c5', 'k')).toMatch(/…c5 takes d4 away from their knight on b3/);
});

it('…c6 covers no square their answer uses (control)', () => {
  expect(run('c6').some((x) => x.kind === 'prophylaxis')).toBe(false);
});

it('the act carries its habit: ask where their pieces want to go next (v4 #157)', () => {
  const m = run('c5').find((x) => x.kind === 'prophylaxis');
  expect(renderHabitMoment(m!, '…c5', 'k')).toMatch(/Before each move, ask where their pieces want to go next\.$/);
  // said once on the board: no second square-first habit for the same square
  expect(run('c5').some((x) => x.kind === 'square-first' && x.square === 'd4')).toBe(false);
});
