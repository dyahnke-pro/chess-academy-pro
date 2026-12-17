// 358seoKegqA #106: Bd3 stands on the d-file in front of the queen on d1,
// with their rook on d8 behind only their own bishop on d7.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';

const FEN = '3r1rk1/pp1bq1p1/2n1pn1p/2p5/2P5/2N2NP1/PP2BP1P/R2QR1K1 w - - 3 17';
const R = (moves: string[], evaluation: number) => ({ moves, evaluation, mate: null });
// The stored read of the board (bench r4), White's view.
const READS = [
  R(['d1c2', 'c6d4', 'f3d4', 'c5d4', 'c3e4', 'd7c6'], -109),
  R(['e2d3', 'e6e5', 'd1b1', 'd7g4', 'f3h4', 'e7f7'], -114),
  R(['d1c1', 'e6e5', 'e2f1', 'e7f7', 'f1g2', 'f6g4'], -120),
  R(['e2f1', 'd7e8', 'd1b1', 'f6g4', 'f1h3', 'e8h5'], -121),
];

describe('tryLines — a piece put in front of the queen on a line their slider x-rays', () => {
  const all = tryLines({ fen: FEN, reads: READS, rating: 1500, played: 'Bf1' });
  it('Bd3: the bishop goes in front of the queen on the d-file, the rook on d8 behind their bishop', () => {
    const t = all.find((x) => x.uci === 'e2d3' && x.claim.kind === 'xray-front');
    expect(t).toBeDefined();
    expect(renderTryLine(t!, 'w', 0)).toBe('Bd3 puts your bishop on d3 in front of your queen on d1 on the d-file, and their rook on d8 looks down it through only their bishop on d7: once that bishop moves, the rook hits your bishop with the queen behind it.');
  });
  it('control: Bf1 and Qc2 leave nothing in front of the queen on that file', () => {
    expect(all.some((x) => (x.uci === 'e2f1' || x.uci === 'd1c2' || x.uci === 'd1c1') && x.claim.kind === 'xray-front')).toBe(false);
  });
});
