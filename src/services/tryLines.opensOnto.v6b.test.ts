// v6b #49 (Sicilian ply 18): Nb5 takes the knight off the c-file, and the
// queen on c7 reaches c2 — the line plays …Qxc2.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = 'r4rk1/ppqbbppp/3ppn2/8/P2QP3/2N2N2/1PP2PPP/R1BR2K1 w - - 0 11';
const BF4: [number, string[]] = [5, ['c1f4', 'd7c6', 'f4d6', 'e7d6', 'd4d6', 'c7d6', 'd1d6', 'c6e4']];
const NB5: [number, string[]] = [-187, ['c3b5', 'd7b5', 'a4b5', 'c7c2', 'c1g5', 'h7h6', 'g5f6', 'e7f6', 'd4b4', 'c2b2']];

describe('the try that opens a line onto its own unit', () => {
  it('Nb5: the knight leaves the c-file and …Qxc2 comes', () => {
    expect(said(FEN, [BF4, NB5], 'b')).toContain('Nb5 moves their knight out of the way of your queen on c7, which then reaches their pawn on c2: …Qxc2 comes in the line.');
  });
  it('control: the best move Bf4 opens nothing', () => {
    expect(said(FEN, [BF4, NB5], 'b').some((x) => /^Bf4 moves/.test(x))).toBe(false);
  });
});
