// Two minors for a rook in the middlegame: the phase-free half is said too —
// traded down to an ending the rook often catches up (Danya v4 26ZXZEiudhA
// game 1, Bf4 …Rxf4 Nxf4 …Qxf4). Reads as in tryLines.twoMinors.test.ts.
import { it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r1b3k1/ppp1prb1/2nq2pp/3p4/3P4/2PN1N1P/PP3PP1/R1BQK2R w KQ - 4 12';
const reads = [
  { evaluation: 69, mate: null, moves: ['e1g1', 'g6g5', 'f1e1', 'a7a5', 'd3e5', 'c6e5', 'f3e5', 'g7e5', 'e1e5', 'c8f5', 'd1e2', 'd6a6', 'e2a6', 'a8a6', 'e5d5'], earlier: null },
  { evaluation: 8, mate: null, moves: ['d1e2', 'g6g5', 'h3h4', 'g5g4', 'f3e5', 'c6e5', 'd3e5', 'g7e5', 'e2e5', 'd6e5', 'd4e5', 'g8g7', 'h4h5', 'c8f5', 'c1e3'], earlier: null },
  { evaluation: -3, mate: null, moves: ['c1e3', 'g6g5', 'e1g1', 'c8f5', 'f3e5', 'c6e5', 'd3e5', 'g7e5', 'd4e5', 'd6e6', 'd1e2', 'b7b6'], earlier: null },
  { evaluation: -267, mate: null, moves: ['c1f4', 'f7f4', 'd3f4', 'd6f4', 'e1g1', 'f4d6', 'f1e1', 'c8f5', 'e1e3', 'a8f8', 'd1b3', 'f5c8', 'a1e1', 'a7a6'], earlier: null },
];

it('the middlegame imbalance carries the ending half: the rook often catches up', () => {
  const t = tryLines({ fen: FEN, reads, rating: 1500, played: null }).find((x) => x.uci === 'c1f4' && x.claim.kind === 'wins');
  expect(renderTryLine(t!, 'b', 0)).toMatch(/Trade down to an ending, though, and the rook often catches up, picking off pawns\./);
});

it('a try with no minors-for-rook trade says nothing of the rook catching up (control)', () => {
  const s = tryLines({ fen: FEN, reads, rating: 1500, played: null }).filter((x) => x.uci !== 'c1f4').map((t) => renderTryLine(t, 'b', 0) ?? '').join(' ');
  expect(s).not.toMatch(/rook often catches up/);
});
