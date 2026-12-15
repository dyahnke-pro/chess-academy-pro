// A move is not credited with a threat that stood before it (coordinator bug 1,
// -FRuDd_oXz4 29…Kf8): the pawn on g4 already hit the knight on h3.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { detectNewThreat } from './groundedAnswer';

const threatAfter = (fenBefore: string, san: string) => { const c = new Chess(fenBefore); const m = c.move(san); return detectNewThreat(fenBefore, c.fen(), m.color); };

describe('a threat that already stood is not the move\'s', () => {
  it('29…Kf8 steps out of check: …gxh3 was there before', () => {
    expect(threatAfter('6k1/p1p2r2/3p2Rp/2pP3r/2P1Qppq/7N/P1P2P2/5K1R b - - 1 29', 'Kf8')).toBeNull();
  });
  it('a threat the move itself makes is still said (the Scholar\'s-mate shape: Qh5 then Bc4 threatens Qxf7#)', () => {
    const t = threatAfter('r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3', 'Bc4');
    expect(t?.san).toBe('Qxf7#');
  });
});
