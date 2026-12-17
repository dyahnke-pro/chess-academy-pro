// v6b F0 / F28 (Sicilian): a trapped piece that can trade itself off is not
// trapped, and a trap the engine's line never cashes is not said.
import { describe, it, expect } from 'vitest';
import { safeSquaresOf } from './trappedPiece';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

describe('a capture that pays for the piece is a way out', () => {
  it('Bxd7+ is an escape for the bishop on b5 after Qc4 …a6', () => {
    expect(safeSquaresOf('r1b1k2r/1pqnbppp/p2ppn2/1B6/P1Q1P3/2N2N2/1PP2PP1/R1B2RK1 w kq - 0 10', 'b5')).toContain('d7');
  });
  it('control: a capture of a pawn that loses the bishop is not', () => {
    expect(safeSquaresOf('r1b1k2r/1pqnbppp/p2ppn2/1B6/P1Q1P3/2N2N2/1PP2PP1/R1B2RK1 w kq - 0 10', 'b5')).not.toContain('a6');
  });
});

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

describe('a trap is said only when the line cashes it', () => {
  it('after Nf5 the bishop on c8 is not said trapped when the line plays …Qf6', () => {
    const fen = 'bnBr1rk1/5ppp/1pqN1b2/1N2p3/PP2P3/4Q2P/2P2PP1/R2R2K1 b - - 4 21';
    const t = said(fen, [[-273, ['f6e7', 'd6f5', 'c6f6', 'f5e7', 'f6e7', 'd1d8', 'f8d8', 'c8g4', 'e7b4']], [-100, ['c6c8', 'd6c8', 'd8c8', 'e3b6']]], 'b');
    expect(t.some((x) => /bishop on c8 is trapped/.test(x))).toBe(false);
  });
});
