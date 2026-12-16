// Mirror build 15, 6si_sctYAS0 #71: Nxe6 sets up a discovered check, but
// …Kf7 steps the king off the e-file before it can come.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r4b1r/p3k1pp/1qn1pn2/6N1/2pP4/8/2P2PPP/RNBQR1K1 w - - 4 16';
const R = (moves: string[], evaluation: number) => ({ moves, evaluation, mate: null });
// The stored wide read of the board (bench r1 try-reads), White's view.
const READS = [
  R(['e1e6', 'e7d7', 'd4d5', 'f8c5', 'd5c6', 'd7c8', 'b1d2', 'h7h6', 'd2c4', 'b6b4'], 609),
  R(['d4d5', 'c6d4', 'b1d2', 'a8d8'], 580),
  R(['c1a3', 'e7d7', 'g5e6', 'f8a3', 'b1a3'], 548),
  R(['g5e6', 'e7f7', 'b1d2', 'f8b4', 'd2c4', 'b6b5', 'd1d3', 'f7g8', 'c2c3', 'a8e8', 'c1g5'], 513),
];

describe('tryLines — the discovery the king sidesteps', () => {
  it('Nxe6: the knight stands between the rook on e1 and the king; …Kf7 steps off the file', () => {
    const t = tryLines({ fen: FEN, reads: READS, rating: 1500, played: 'Nxe6' }).find((x) => x.claim.kind === 'discovery-dodged');
    expect(t).toBeDefined();
    expect(renderTryLine(t!, 'w', 0)).toBe('Nxe6 sets up a discovered check: your knight on e6 is the only piece between your rook on e1 and their king on e7. But …Kf7 steps the king off the e-file to f7 before the knight can move, so the check never comes, and the engine prefers Rxe6+.');
  });
  it('control: Rxe6+ (the engine\'s best) gives check at once — no dodged discovery', () => {
    expect(tryLines({ fen: FEN, reads: READS, rating: 1500, played: 'Rxe6+' }).some((x) => x.claim.kind === 'discovery-dodged' && x.uci === 'e1e6')).toBe(false);
  });
});
