// v6b #344 (Sicilian line board, ply 54): …Bxd6 Rxd6 — the rook takes back
// and hits the b6 pawn along the sixth rank.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

describe('a piece that takes back and hits', () => {
  it('…Bxd6 Rxd6 hits the pawn on b6', () => {
    const fen = 'bnr3k1/5pp1/1p1N2p1/2b1p3/P3P3/2P4P/5PP1/R2R2K1 b - - 1 28';
    const t = said(fen, [[-49, ['c5d6', 'd1d6', 'b8d7', 'd6b6']], [-45, ['c8c6', 'd6b5']]], 'b');
    expect(t).toContain('If …Bxd6, Rxd6 takes back and hits your pawn on b6 as it does.');
  });
  it('control: with b6 guarded by a pawn on a7, nothing is said', () => {
    const fen = 'bnr3k1/p4pp1/1p1N2p1/2b1p3/P3P3/2P4P/5PP1/R2R2K1 b - - 1 28';
    const t = said(fen, [[-49, ['c5d6', 'd1d6', 'b8d7', 'd6d7']], [-45, ['c8c6', 'd6b5']]], 'b');
    expect(t.some((x) => /hits your pawn on b6/.test(x))).toBe(false);
  });
});

