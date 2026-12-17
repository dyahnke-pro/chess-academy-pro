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
  // Merge v6b: the engine's line saves the bishop (…Qc6 Bc8, guarded by the d6
  // knight), so no trap is claimed — a trap is said only when the line takes the
  // piece (lineTakes, F0). #126 stays open.
  it('Ncb5: the line saves the bishop on c8, so no trap is claimed', () => {
    const t = said(FEN, LINES, 'b');
    expect(t.some((x) => /their bishop on a6 (is trapped|has no way out)/.test(x))).toBe(false);
  });
  it('a trap made by the other side names no own piece', () => {
    const t = said(FEN, LINES, 'b');
    expect(t.some((x) => /^After Bf1/.test(x) && /now stands where/.test(x))).toBe(false);
  });
});

// Mirror PmStO-m1Eu4 #80: …Ne8 is a passive post.
describe('a passive post (#80)', () => {
  const FEN80 = 'r4rk1/1bqnbppp/pp1ppn2/8/P1NQP3/2N4P/1PP2PP1/R1BR1BK1 b - - 3 13';
  const L80: L[] = [
    { moves: ['a8d8', 'c1g5', 'h7h6'], cp: 45 },
    { moves: ['f6e8', 'c1e3', 'e7f6'], cp: 94 },
  ];
  it('…Ne8: the knight keeps few squares on e8', () => {
    const t = said(FEN80, L80, 'b');
    expect(t.some((x) => /^…Ne8 puts the knight on e8, a passive post: from there it can step to one square, against 4 from f6\.$/.test(x))).toBe(true);
  });
  it('not said for the engine\'s own move', () => {
    const t = said(FEN80, [{ moves: ['f6e8', 'c1e3'], cp: 40 }, { moves: ['a8d8', 'c1g5'], cp: 45 }], 'b');
    expect(t.some((x) => /passive post/.test(x))).toBe(false);
  });
});
