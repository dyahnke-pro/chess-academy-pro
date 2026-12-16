// Builder 16, video 6si_sctYAS0: verdict words that outrun a shallow read.
import { describe, it, expect } from 'vitest';
import { whyNotMove } from './whyNotMove';
import type { WeighRead } from './weighedMoves';

const rd = (evaluation: number, moves: string): WeighRead => ({ evaluation, mate: null, moves: moves.split(' ') });
const kinds = (fen: string, reads: WeighRead[], san: string): string[] => whyNotMove({ fen, student: 'w', rating: 1500, reads, played: null, priorMove: null })
  .filter((w) => w.san === san).map((w) => (w as { reason?: { kind?: string } }).reason?.kind ?? '');

describe('#4 a check whose attack wins material after the king steps does not "only chase"', () => {
  it('Ba3+ …Kd8 Ne6+ and Nxf8: the attack wins the bishop (the bench read of the game board)', () => {
    const fen = 'r4b1r/p3k1pp/1qn1pn2/6N1/2pP4/8/2P2PPP/RNBQR1K1 w - - 4 16';
    const reads = [rd(680, 'e1e6 e7d7 d4d5 b6c7 d5c6 d7c8 b1d2 f8c5'), rd(586, 'c1a3 e7d8 g5e6 d8e8 e6f8 e8f7 b1d2 a8e8'), rd(564, 'd4d5 c6d8 c1a3 e7e8 g5e6 e8f7'), rd(528, 'b1d2 b6b5 g5e6 e7f7')];
    expect(kinds(fen, reads, 'Ba3+')).not.toContain('king-runs');
  });
  it('control: a rook check that wins nothing still only chases', () => {
    const fen = '4k3/8/8/8/8/8/8/R3K3 w - - 0 1';
    const reads = [rd(600, 'e1d2 e8d7 a1a7'), rd(530, 'a1a8 e8d7 e1d2')];
    expect(kinds(fen, reads, 'Ra8+')).toContain('king-runs');
  });
});
