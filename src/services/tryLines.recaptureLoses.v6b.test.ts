// v6b #124 (Sicilian ply 39): Qd3 guards the bishop on a6 and the knight on
// d6; after …Nxa6, taking back with the queen drops the d6 knight to …Rxd6.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = 'bn1r1rk1/2q2ppp/Bp1N1b2/4p3/PP2P3/2N1Q2P/2P2PP1/R2R2K1 w - - 1 20';
const NCB5: [number, string[]] = [237, ['c3b5', 'c7c6', 'a6c8', 'g7g6']];
const QD3: [number, string[]] = [-200, ['e3d3', 'b8a6', 'c3b5', 'c7b8', 'd3c3', 'f6e7']];

describe('the take-back that gives up the guard the try had added', () => {
  it('Qd3 …Nxa6: taking back with the queen drops the d6 knight', () => {
    expect(said(FEN, [NCB5, QD3], 'b')).toContain('If Qd3 …Nxa6, taking back with Qxa6 drops their knight on d6 to …Rxd6.');
  });
  it('control: the best move Ncb5 carries no such line', () => {
    expect(said(FEN, [NCB5, QD3], 'b').some((x) => /^If Ncb5.*taking back/.test(x))).toBe(false);
  });
});
