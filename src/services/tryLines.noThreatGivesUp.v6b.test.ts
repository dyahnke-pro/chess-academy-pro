// v6b #294's board: …d5 Nb3 takes the d2 knight off e4, and …dxe4 wins the
// pawn — the reply is no free move and e4 cannot "be left where it is".
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>, seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = 'r1b2rk1/2q1bppp/ppnppn2/8/P3PP2/2N4P/1PPN1QP1/R1BR1BK1 b - - 2 14';
const D5: [number, string[]] = [-76, ['d6d5', 'd2b3', 'd5e4', 'c1e3', 'a8b8', 'd1d2', 'e7b4', 'd2d1']];
const NB4: [number, string[]] = [-35, ['c6b4', 'd2f3', 'c8b7', 'f1d3', 'd6d5', 'e4e5', 'f6e4', 'd3e4']];

describe('a reply that gives the hit unit up is no free move', () => {
  it('…d5 Nb3: no "threatens nothing", and the pawn is won', () => {
    const s = said(FEN, [D5, NB4], 'b');
    expect(s.some((x) => /^If …d5, it hits .* threatens nothing/.test(x))).toBe(false);
    expect(s.some((x) => /…d5 Nb3 …dxe4.*(win their pawn on e4|wins their pawn on e4)/.test(x))).toBe(true);
  });
});

// v6b merge control (PmStO #70): Nc4 hits b6 and d6, the exchange count calls one
// winnable, but the engine's line never takes either — "nothing serious" stands.
describe('a hit the line leaves alone is still nothing serious', () => {
  const FEN70 = 'r4rk1/1bqnbppp/pp1ppn2/8/P2QP3/2N4P/1PPN1PP1/R1BR1BK1 w - - 2 13';
  const NC4: [number, string[]] = [21, ['d2c4', 'f8d8', 'c1g5', 'd7c5', 'e4e5', 'd6e5', 'd4e5', 'c7e5', 'c4e5', 'd8d1', 'a1d1', 'h7h6']];
  const QE1: [number, string[]] = [-21, ['d1e1', 'f8e8', 'd2c4', 'c7c6', 'b2b4', 'd6d5', 'b4b5', 'a6b5', 'a4b5', 'c6c8', 'a1a8', 'b7a8']];
  it('If Nc4, it threatens nothing serious', () => {
    const s = said(FEN70, [NC4, QE1], 'b');
    expect(s.some((x) => /^If Nc4, it hits .* threatens nothing serious/.test(x))).toBe(true);
  });
});
