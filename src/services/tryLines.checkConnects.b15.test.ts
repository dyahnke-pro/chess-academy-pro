// Mirror build 15, 6si_sctYAS0 #130: Qc6+ is hasty — …Kf7 steps out and
// connects the rooks (d18: Qc6+ +0.6 against Re1 +4.0).
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = 'r3k2r/p3b1pp/4Qn2/8/2pq4/8/2P2PPP/RNB2RK1 w kq - 1 17';
const R = (moves: string[], evaluation: number) => ({ moves, evaluation, mate: null });
const READS = [R(['f1e1', 'd4d7', 'e6c4'], 400), R(['c1a3', 'd4d7', 'e6c4'], 270), R(['e6c6', 'e8f7', 'c6b7'], 60)];

describe('tryLines — the hasty check that connects their rooks', () => {
  it('Qc6+ …Kf7', () => {
    const t = tryLines({ fen: FEN, reads: READS, rating: 1500, played: 'Qc6+' }).find((x) => x.claim.kind === 'check-connects');
    expect(t).toBeDefined();
    expect(renderTryLine(t!, 'w', 0)).toBe('Qc6+ is a hasty check: …Kf7 steps out of it and connects their rooks on a8 and h8, which the king stood between. The engine prefers Re1.');
  });
  it('control: the check costs nothing — not called hasty', () => {
    const reads = [R(['e6c6', 'e8f7', 'c6b7'], 400), R(['f1e1', 'd4d7', 'e6c4'], 390)];
    expect(tryLines({ fen: FEN, reads, rating: 1500, played: 'Qc6+' }).some((x) => x.claim.kind === 'check-connects')).toBe(false);
  });
});
