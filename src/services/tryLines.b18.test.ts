// Builder 18 (video -FRuDd_oXz4 ply 52): a tie is a claim about one search.
import { agreeing } from '../test/agreeingRead';
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';
import type { WeighRead } from './weighedMoves';

const FEN = '5rk1/p1p5/3p3p/2pP2pr/2P2p1q/5Q1N/P1P2P2/4RK1R w - - 0 27';
const said = (reads: WeighRead[]): string[] => tryLines({ fen: FEN, reads, rating: DEFAULT_STUDENT_RATING, played: null, confirm: agreeing(reads) })
  .filter((t) => t.claim.kind === 'verdict' && t.uci === 'e1e6').map((t) => renderTryLine(t, 'w', 'k') ?? '');
// The record's reads after …g5: the board's own read (Re7 first) and Re6, the
// move played next, read on its own board (a ply deeper).
const ROOT: WeighRead[] = [
  { evaluation: 469, mate: null, moves: ['e1e7', 'g5g4', 'f3e4', 'h5f5'] },
  { evaluation: 420, mate: null, moves: ['f1e2', 'g5g4', 'e1g1', 'h5e5'] },
  { evaluation: 310, mate: null, moves: ['f3d3', 'h4g4', 'f2f3', 'g4f5'] },
];
const RE6 = { evaluation: 483, mate: null, moves: ['e1e6', 'a7a6', 'e6g6'] };

describe('the move read on its own board settles the order', () => {
  it('Re6 read a ply deeper above Re7 on the root read: the engine\'s own choice', () => {
    expect(said([...ROOT, { ...RE6, ownBoard: true }])).toContain("Re6 is the engine's own choice here, and you stay winning.");
  });
  it('control: the same scores on one search are a tie', () => {
    expect(said([...ROOT, RE6])).toContain("Re6 is one of the engine's top moves here, with Re7 just as good, and you stay winning.");
  });
});
