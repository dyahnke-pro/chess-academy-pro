// v6b #149's board: after …Qg6 Nbd6 …Bxd6 Qxg6 the bishop on d6 falls to Nxd6
// whichever pawn takes back — the line's own …hxg6 drops it too, so …fxg6 is
// not named as the take-back that drops it.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = 'bnBr1rk1/5ppp/1pq5/1N2pN2/Pb2P3/6QP/2P2PP1/R2R2K1 b - - 1 23';
const QF6: [number, string[]] = [-86, ['c6f6', 'b5c7', 'a8e4', 'd1d8', 'f8d8', 'g3g4', 'e4f5', 'c8f5', 'b4c5', 'a1f1', 'h7h5', 'g4f3', 'g7g6']];
const QG6: [number, string[]] = [-11, ['c6g6', 'b5d6', 'b4d6', 'g3g6', 'h7g6', 'f5d6', 'd8c8', 'd6c8', 'f8c8', 'd1d6']];

describe('a take-back that loses no more than the line\'s own', () => {
  it('…Qg6 Nbd6 …Bxd6 Qxg6: …fxg6 is not said to drop the d6 bishop', () => {
    expect(said(FEN, [QF6, QG6], 'b').some((x) => /taking back with …fxg6 drops/.test(x))).toBe(false);
  });
});
