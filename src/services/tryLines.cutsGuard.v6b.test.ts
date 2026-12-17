// v6b #329 (Sicilian ply 44): Nbd6 stands between the bishop on b4 and e7,
// so Ne7+ would fork the king and the queen on c6 — …Bxd6 is forced.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = 'bnBr1rk1/5ppp/1pq5/1N2pN2/Pb2P3/4Q2P/2P2PP1/R2R2K1 w - - 0 23';
const NBD6: [number, string[]] = [310, ['b5d6', 'b4d6', 'e3g5', 'g7g6', 'd1d6', 'd8d6', 'f5e7', 'g8g7']];
const RXD8: [number, string[]] = [99, ['d1d8', 'f8d8', 'e3g5', 'c6f6', 'f5h6', 'g8f8', 'g5f6', 'g7f6']];

describe('the try that cuts a guard and threatens a forking check', () => {
  it('Nbd6 cuts the bishop off e7: Ne7+ would fork king and queen', () => {
    expect(said(FEN, [NBD6, RXD8], 'b')).toContain('Nbd6 cuts your bishop on b4 off e7, so Ne7+ next would fork your king and the queen on c6.');
  });
  it('control: Rxd8 cuts nothing', () => {
    expect(said(FEN, [NBD6, RXD8], 'b').some((x) => /^Rxd8 cuts/.test(x))).toBe(false);
  });
  it('control: taking the slider is no cut (Rxd6 on the next board)', () => {
    const f = 'bnBr1rk1/5ppp/1pqb4/4pN2/P3P3/4Q2P/2P2PP1/R2R2K1 w - - 0 24';
    expect(said(f, [[300, ['d1d6', 'd8d6', 'f5e7', 'g8f8']]], 'b').some((x) => / cuts /.test(x))).toBe(false);
  });
});
