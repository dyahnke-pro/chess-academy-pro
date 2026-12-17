// WHAT A PAWN TRY COSTS ITS OWN STRUCTURE (mirror -FRuDd_oXz4 #85/#86, his "once
// h5 is in, f4 would weaken your own king"). On the board after h5 …Nh8 the
// engine rates f4 most of a pawn below the best move, and the board shows his
// reason: with the f-pawn gone from f2 and the h-pawn already past, nothing can
// guard g3, the pawn in front of the king.
import { agreeing } from '../test/agreeingRead';
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null, confirm: agreeing(lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves }))) })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

const FEN = 'r1b2rkn/p1p1qppp/1p1p4/2nPp2P/2P1P3/3BB1P1/P1P2P1K/R2Q1RN1 w - - 1 17';
const QE2: [number, string[]] = [-24, ['d1e2', 'f7f6', 'f2f3', 'h8f7', 'g1h3', 'c8d7', 'g3g4', 'f7g5']];
const KG2: [number, string[]] = [-29, ['h2g2', 'c5d3', 'c2d3', 'f7f5', 'e4f5', 'f8f5', 'g1h3', 'h7h6']];
const F4: [number, string[]] = [-89, ['f2f4', 'e5f4', 'f1f4', 'f7f6', 'g1f3', 'h8f7', 'd1e2', 'c8d7', 'g3g4', 'a8e8', 'a1f1']];
const SHIELD = 'After f4: your f4 changes the plan: your pawn on g3 has no pawn left that can guard it, so it is a new target, next to c4. It is also the pawn in front of your king on h2.';

describe('the pawn try that strips the king pawn of its last pawn guard', () => {
  it('f4 after h5 …Nh8: a clear step down, and g3 is left with no pawn guard', () => {
    const t = said(FEN, [QE2, KG2, F4]);
    expect(t).toContain('f4 is a clear step down from Qe2, and they stay a little better.');
    expect(t).toContain(SHIELD);
  });
  it('control: the line takes back with the g-pawn (…exf4 gxf4) — g3 is gone, so it is no target', () => {
    const t = said(FEN, [QE2, KG2, [-89, ['f2f4', 'e5f4', 'g3f4', 'f7f6', 'g1f3', 'h8f7']]]);
    expect(t.some((x) => /pawn on g3 has no pawn left/.test(x))).toBe(false);
  });
  it('control: with the h-pawn still on h2 (king on g1) g3 can be guarded, and nothing is said about it', () => {
    const fen = 'r1b2rkn/p1p1qppp/1p1p4/2nPp3/2P1P3/3BB1P1/P1P2P1P/R2Q1RK1 w - - 1 17';
    const t = said(fen, [[-24, ['d1e2', 'f7f6', 'f2f3', 'h8f7']], [-29, ['g1g2', 'c5d3', 'c2d3', 'f7f5']], [-89, ['f2f4', 'e5f4', 'f1f4', 'f7f6', 'd1e2', 'h8f7']]]);
    expect(t.some((x) => /pawn on g3 has no pawn left/.test(x))).toBe(false);
  });
});
