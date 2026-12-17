// Mirror PmStO-m1Eu4 #126: Ncb5 traps their own bishop on a6 — the knight now
// stands on b5, where the bishop could have gone.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

type L = { moves: string[]; cp: number };
const said = (fen: string, lines: L[], seat: 'w' | 'b'): string[] =>
  tryLines({ fen, reads: lines.map((l) => ({ evaluation: l.cp, mate: null, moves: l.moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, seat, 1)).filter((x): x is string => !!x);

const FEN = 'bn1r1rk1/2q2ppp/Bp1N1b2/4p3/PP2P3/2N1Q2P/2P2PP1/R2R2K1 w - - 1 20';
const LINES: L[] = [
  { moves: ['c3b5', 'c7c6', 'a6c8', 'f6e7', 'c2c3'], cp: 267 },
  { moves: ['a6f1', 'b8c6', 'c3d5', 'a8d5', 'e4d5'], cp: 149 },
];

describe('a trap shut by its own piece (#126)', () => {
  it('Ncb5: the knight stands on b5, the bishop\'s square', () => {
    const t = said(FEN, LINES, 'b');
    expect(t.some((x) => /their bishop on a6 (is trapped|has no way out).* Their knight on b5 now stands where the bishop could have gone\.$/.test(x))).toBe(true);
  });
  it('a trap made by the other side names no own piece', () => {
    const t = said(FEN, LINES, 'b');
    expect(t.some((x) => /^After Bf1/.test(x) && /now stands where/.test(x))).toBe(false);
  });
});
