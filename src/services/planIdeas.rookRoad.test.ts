// A back-rank rook's road into the game (Danya v4 26ZXZEiudhA game 1, after
// 15…a5: …a4, then the rook via a5 to b5, hitting the knight on b3).
import { it, expect } from 'vitest';
import { planIdeas } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';

const lines = [{ evaluation: -540, mate: null, moves: ['f3e5', 'c6e5', 'd4e5', 'g7e5'] }];

it('the a8 rook: after …a4 it comes to a5 and swings to b5, hitting the knight on b3', () => {
  const p = planIdeas({ fen: 'r5k1/2p1p1b1/1pnq2pp/p2p1b2/3P1r2/1NP2N1P/PP1Q1PP1/2KR3R w - - 0 16', prior: null, lines }).find((x) => x.kind === 'rook-road' && x.side === 'b');
  expect(p).toMatchObject({ rook: 'a8', via: 'a5', to: 'b5', target: { piece: 'n', square: 'b3' } });
  expect(renderPlanIdea(p!, 'b', 'k')).toMatch(/Your rook on a8 has a road into the game: after …a4 it comes to a5 and swings to b5, where it hits their knight on b3\./);
});

it('with the pawn still on a7 the road is shut (control)', () => {
  const p = planIdeas({ fen: 'r5k1/p1p1p1b1/1pnq2pp/3p1b2/3P1r2/1NP2N1P/PP1Q1PP1/2KR3R b - - 3 15', prior: null, lines: [] }).find((x) => x.kind === 'rook-road' && x.side === 'b');
  expect(p).toBeUndefined();
});
