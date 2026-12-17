// A bad try's verdict says where it leaves the game (Danya v4 …c5 c4: still lost for them).
import { agreeing } from '../test/agreeingRead';
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r2rb1k1/2p1n1pp/pp2Rp2/3n4/P2P1qN1/1P1B1N1P/2P2PP1/R2Q2K1 b - - 0 22';
const reads = [
  { evaluation: 264, mate: null, moves: ['d5c3', 'g2g3', 'f4g4', 'h3g4', 'c3d1', 'e6e7', 'e8c6', 'f3h4'], earlier: null },
  { evaluation: 334, mate: null, moves: ['h7h5', 'g2g3', 'd5c3', 'g3f4', 'c3d1', 'g4h2', 'e7d5', 'a1d1'], earlier: null },
  { evaluation: 355, mate: null, moves: ['e8d7', 'g2g3', 'f4g4', 'h3g4', 'd7e6', 'g4g5', 'e6g4', 'g5f6'], earlier: null },
  { evaluation: 438, mate: null, moves: ['c7c5', 'c2c4', 'h7h5', 'g4h2', 'e8d7', 'c4d5', 'd7e6', 'd5e6'], earlier: null },
];

describe('the standing after a bad try', () => {
  it('…c5: the answer is c4, and you are winning after it', () => {
    const v = tryLines({ fen: FEN, reads, rating: 1500, played: null, confirm: agreeing(reads) }).find((t) => t.uci === 'c7c5' && t.claim.kind === 'verdict');
    expect(v).toBeTruthy();
    const text = renderTryLine(v!, 'w', 'k');
    expect(text).toContain('The answer is c4');
    expect(text).toMatch(/After it, you are winning\.$/);
  });
  it('a good try keeps its own standing clause, with no "After it" (control)', () => {
    const v = tryLines({ fen: FEN, reads, rating: 1500, played: null, confirm: agreeing(reads) }).find((t) => t.uci === 'd5c3' && t.claim.kind === 'verdict');
    expect(v ? renderTryLine(v, 'w', 'k') : '').not.toContain('After it,');
  });
});
