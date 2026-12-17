// Two minor pieces for a rook: the count says a point, the middlegame says
// more (Danya v4 26ZXZEiudhA game 1, after 12.Nd3 …Qd6: Bf4 …Rxf4 Nxf4
// …Qxf4). Reads: Stockfish 18 depth 12 (MultiPV 5) and Bf4 on its own at
// depth 16, saved here.
import { it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { tryLines, twoMinorsForRook } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r1b3k1/ppp1prb1/2nq2pp/3p4/3P4/2PN1N1P/PP3PP1/R1BQK2R w KQ - 4 12';
const reads = [
  { evaluation: 69, mate: null, moves: ['e1g1', 'g6g5', 'f1e1', 'a7a5', 'd3e5', 'c6e5', 'f3e5', 'g7e5', 'e1e5', 'c8f5', 'd1e2', 'd6a6', 'e2a6', 'a8a6', 'e5d5'], earlier: null },
  { evaluation: 8, mate: null, moves: ['d1e2', 'g6g5', 'h3h4', 'g5g4', 'f3e5', 'c6e5', 'd3e5', 'g7e5', 'e2e5', 'd6e5', 'd4e5', 'g8g7', 'h4h5', 'c8f5', 'c1e3'], earlier: null },
  { evaluation: -3, mate: null, moves: ['c1e3', 'g6g5', 'e1g1', 'c8f5', 'f3e5', 'c6e5', 'd3e5', 'g7e5', 'd4e5', 'd6e6', 'd1e2', 'b7b6'], earlier: null },
  { evaluation: -267, mate: null, moves: ['c1f4', 'f7f4', 'd3f4', 'd6f4', 'e1g1', 'f4d6', 'f1e1', 'c8f5', 'e1e3', 'a8f8', 'd1b3', 'f5c8', 'a1e1', 'a7a6'], earlier: null },
];

it('Bf4 …Rxf4 Nxf4 …Qxf4: two minors for a rook, said beyond the count', () => {
  const t = tryLines({ fen: FEN, reads, rating: 1500, played: null }).find((x) => x.uci === 'c1f4' && x.claim.kind === 'wins');
  expect(t).toBeDefined();
  const s = renderTryLine(t!, 'b', 0);
  expect(s).toMatch(/two minor pieces for a rook/);
  expect(s).toMatch(/middlegame two pieces usually beat a rook, so you stand better/);
});

it('a plain trade of a rook for a rook is no imbalance; the ending half (control)', () => {
  const c = new Chess('k7/8/8/8/8/8/K7/R6r w - - 0 1');
  const m = c.move('Rxh1');
  expect(twoMinorsForRook([m], c)).toBeNull();
  const e = new Chess('4k3/8/8/8/8/2n5/2b5/R3K3 w - - 0 1');
  const fake = [{ color: 'b', captured: 'r' }, { color: 'w', captured: 'n' }, { color: 'w', captured: 'b' }] as never;
  expect(twoMinorsForRook(fake, e)).toMatchObject({ minorsTo: 'w', phase: 'ending' });
});
