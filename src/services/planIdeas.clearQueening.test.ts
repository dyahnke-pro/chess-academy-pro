// The piece leaves the queening square only in a line that then queens the
// pawn (Danya v4 26ZXZEiudhA game 1, 35…h2: Rxh2 …Rxh2 takes the pawn away,
// it clears nothing). Reads: Stockfish 18 depth 12, MultiPV 5, saved here.
import { it, expect } from 'vitest';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const FEN = '2r3k1/4p3/5b2/5Pp1/1P6/1KP1RP2/R6p/7r w - - 0 36';
const lines = [
  { evaluation: -574, mate: null, moves: ['a2b2', 'g8f7', 'b4b5', 'c8c5', 'b3b4', 'c5e5', 'e3d3', 'h1e1', 'b2h2', 'e1b1', 'b4c4', 'b1b5', 'd3d5', 'e5d5', 'h2h7', 'f6g7'] },
  { evaluation: -667, mate: null, moves: ['a2h2', 'h1h2', 'f3f4', 'g5f4', 'e3f3', 'h2d2', 'f3f4', 'g8f7'] },
  { evaluation: -696, mate: null, moves: ['e3e1', 'h1e1', 'a2h2', 'c8c3', 'b3a4', 'e1a1', 'a4b5', 'a1a8'] },
  { evaluation: -771, mate: null, moves: ['b3a4', 'c8a8', 'a4b3', 'h1b1', 'b3c2', 'b1c1', 'c2b2', 'a8a2', 'b2a2', 'h2h1q', 'e3d3'] },
  { evaluation: -843, mate: null, moves: ['a2e2', 'h1b1', 'b3a2', 'h2h1q', 'e2e1', 'b1e1', 'e3e1', 'h1e1', 'b4b5', 'c8a8', 'a2b2'] },
];

it('only a line that queens the pawn clears the square: …Rb1, never …Rxh2', () => {
  const p = planIdeas({ fen: FEN, prior: null, lines }).find((x) => x.kind === 'clear-queening');
  expect(p).toMatchObject({ side: 'b', square: 'h1', pawn: 'h2', move: 'Rb1' });
  expect(renderPlanIdea(p!, 'b', 'k')).not.toMatch(/Rxh2|\+ clears/);
});

it('no line queens the pawn: nothing said (control)', () => {
  const p = planIdeas({ fen: FEN, prior: null, lines: lines.slice(1, 3) }).find((x) => x.kind === 'clear-queening');
  expect(p).toBeUndefined();
});

it('a check that comes only after their replies is not named as one (36…Rxc3+: …Rc1, not …Rc1+)', () => {
  const fen = '6k1/4p3/5b2/5Pp1/1P6/1Kr1RP2/1R5p/7r w - - 0 37';
  const l = [{ evaluation: -575, mate: null, moves: ['e3c3', 'f6c3', 'b3c3', 'h1c1', 'b2c2', 'h2h1q'] }];
  expect(planIdeas({ fen, prior: null, lines: l }).find((x) => x.kind === 'clear-queening')).toMatchObject({ move: 'Rc1' });
});
