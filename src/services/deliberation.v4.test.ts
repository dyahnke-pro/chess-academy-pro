// The best line played out keeps the last move's job (Danya v4 26ZXZEiudhA game 0,
// Rd7: …Rxd7, Nxd7+, and Bxd5 wins a knight and hits the rook on a8). Saved depth-12 reads.
import { describe, it, expect } from 'vitest';
import { buildDeliberation } from './deliberation';
import type { AnalysisLine } from '../types';

const FEN = 'r2r1k2/2p1R1pp/pp6/3nNpNb/P1BP1P2/1P5P/2P2P2/R5K1 w - - 5 29';
const L = (ls: Array<{ evaluation: number; moves: string[] }>): AnalysisLine[] => ls.map((l, i) => ({ ...l, mate: null, rank: i + 1 }) as AnalysisLine);

describe('the best line names what its last move hits', () => {
  it('Rd7: you win a knight, and the bishop on d5 hits their rook on a8', () => {
    const d = buildDeliberation({ analysis: { topLines: L([
      { evaluation: 655, moves: ['e7d7', 'd8d7', 'e5d7', 'f8e7', 'c4d5', 'a8d8', 'd5c6', 'd8d7'] },
      { evaluation: 626, moves: ['c4d5', 'f8e7', 'd5a8', 'd8a8', 'g5h7', 'e7d6', 'c2c3', 'b6b5'] },
      { evaluation: 609, moves: ['e5c6', 'd5e7', 'c6d8', 'f8e8', 'd8e6', 'e8d7', 'a1e1'] },
    ]) }, fenBefore: FEN, moverColor: 'w', prevCapture: null, priorMove: null });
    expect(d.bestLineAfter).toMatch(/you win a knight, and the bishop on d5 hits their rook on a8/);
  });
  it('a line whose last move hits nothing bigger says nothing more (control)', () => {
    const d = buildDeliberation({ analysis: { topLines: L([
      { evaluation: 626, moves: ['c4d5', 'f8e7', 'd5a8', 'd8a8', 'g5h7', 'e7d6', 'c2c3', 'b6b5'] },
      { evaluation: 609, moves: ['e5c6', 'd5e7', 'c6d8', 'f8e8', 'd8e6', 'e8d7', 'a1e1'] },
    ]) }, fenBefore: FEN, moverColor: 'w', prevCapture: null, priorMove: null });
    expect(d.bestLineAfter ?? '').not.toMatch(/hits their/);
  });
});
