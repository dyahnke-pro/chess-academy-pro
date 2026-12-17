// v6b #161 (Sicilian ply 51): …Rxd6 trades down and the line ends Rxb6 …Bxe4 —
// the b6 pawn falls; the win back of e4 names the pawn it pays for.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = 'bnBr1rk1/5pp1/1p1N2p1/1Nb1p3/P3P3/2P4P/5PP1/R2R2K1 b - - 1 26';
const RXC8: [number, string[]] = [-44, ['d8c8', 'd6c8', 'f8c8', 'b5d6', 'c5d6', 'd1d6', 'a8c6', 'a4a5', 'b6a5', 'a1a5', 'f7f6', 'f2f3', 'g8f8', 'd6d2']];
const RXD6: [number, string[]] = [43, ['d8d6', 'b5d6', 'c5d6', 'd1d6', 'f8c8', 'd6b6', 'a8e4', 'a4a5', 'g8f8', 'a5a6', 'b8d7', 'b6b4', 'e4a8', 'a6a7', 'f8e8']];

describe('a win back names the unit it pays for', () => {
  it('…Rxd6: they take the b6 pawn and you win back e4', () => {
    expect(said(FEN, [RXC8, RXD6], 'b').some((x) => x.includes('they take your pawn on b6 and you win back their pawn on e4'))).toBe(true);
  });
  it('control: a win back of a unit worth less than the last one taken names no trade (…Rxc8 … …bxa5)', () => {
    const s = said(FEN, [RXC8, RXD6], 'b').filter((x) => /^If …Rxc8.*win back/.test(x));
    expect(s).toEqual(['If …Rxc8 Nxc8 …Rxc8 Nd6 …Bxd6 Rxd6 …Bc6 a5 …bxa5, you win back their pawn on a5.']);
  });
});
