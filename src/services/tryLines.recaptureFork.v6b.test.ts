// v6b #322 (Sicilian ply 43): after …Qxe4 Qxe4 …Bxe4, Rxf6 works because
// taking back with …gxf6 runs into Ne7+, forking the king and the c8 rook.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = 'bnr3k1/5ppp/1pqR1b2/4pN2/PP2P3/4Q2P/2P2PP1/R5K1 b - - 1 25';
const QC3: [number, string[]] = [325, ['c6c3', 'e3c3', 'c8c3', 'd6b6', 'b8d7', 'b6a6', 'a8e4', 'f5g3']];
const QXE4: [number, string[]] = [437, ['c6e4', 'e3e4', 'a8e4', 'd6f6', 'c8e8', 'f6f7', 'g8f7', 'f5d6', 'f7e7', 'd6e4']];

describe('a take-back that runs into a forking check', () => {
  it('…Qxe4 Qxe4 …Bxe4 Rxf6: …gxf6 runs into Ne7+', () => {
    expect(said(FEN, [QC3, QXE4], 'b')).toContain('If …Qxe4 Qxe4 …Bxe4 Rxf6, taking back with …gxf6 runs into Ne7+, which forks your king and the rook on c8.');
  });
  it('control: …Qc3 Qxc3 …Rxc3 carries no fork', () => {
    expect(said(FEN, [QC3, QXE4], 'b').some((x) => /^If …Qc3.*forks/.test(x))).toBe(false);
  });
});
