// A try that can wait: the reply that answers it is a pawn push or a step
// forward, not a retreat (Danya v4 26ZXZEiudhA game 1, 32…: …Rh4 hits b4,
// b5 moves on). Reads: Stockfish 18 depth 12, MultiPV 5, saved here.
import { it, expect } from 'vitest';
import { whyNotMove } from './whyNotMove';
import { renderWhyNot } from './teachingSentence';

const FEN = '2r3k1/4p3/1R3b2/5Ppp/1P6/2P1RP1r/1K6/8 b - - 0 32';
const reads = [
  { evaluation: -551, mate: null, moves: ['g5g4', 'f3g4', 'h3e3', 'b6f6', 'e3e2', 'b2c1', 'c8c3', 'c1d1', 'e7f6', 'g4h5', 'c3c6', 'b4b5', 'c6d6', 'd1e2'], earlier: null },
  { evaluation: -547, mate: null, moves: ['h5h4', 'b6e6', 'h3h2', 'b2b3', 'h2f2', 'f3f4', 'f2f4', 'e6e7', 'f4f5', 'e7a7'], earlier: null },
  { evaluation: -535, mate: null, moves: ['g8f7', 'b2c2', 'h3h2', 'c2b3', 'h2d2', 'b4b5', 'h5h4', 'c3c4'], earlier: null },
  { evaluation: -524, mate: null, moves: ['h3h4', 'b4b5', 'h4c4', 'e3e7', 'f6e7', 'b6h6', 'g8f7', 'h6h7', 'f7f6'], earlier: null },
  { evaluation: -522, mate: null, moves: ['h3h2', 'b2b3', 'h5h4', 'b4b5', 'h2h1', 'b6c6', 'c8b8', 'b3c2', 'h1h2', 'c2d3'], earlier: null },
];

it('…Rh4 hits the pawn on b4, and b5 moves on to b5 — never "steps back"', () => {
  const w = whyNotMove({ fen: FEN, student: 'b', rating: 1500, reads, played: null, priorMove: null }).find((x) => x.san === 'Rh4');
  expect(w?.reason).toMatchObject({ kind: 'can-wait', back: false });
  const s = renderWhyNot({ name: '…Rh4', alsoNames: [], mine: true, played: false, reason: w!.reason, best: w!.best, bestName: w!.best, costCp: w!.costCp, engineBest: w!.engineBest, stem: 0 });
  expect(s).toMatch(/b5 just moves on to b5/);
  expect(s).not.toMatch(/steps back/);
});
