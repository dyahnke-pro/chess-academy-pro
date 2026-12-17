// THE BEST MOVE STANDS ALONE (mirror -FRuDd_oXz4 #291, his "the correct move is
// e5"). The old sentence ended "you get enough for it", a tail that leaned on
// the line's material; what the reads themselves show at every depth is that
// e5 is first and the next move is a pawn or more behind.
import { agreeing } from '../test/agreeingRead';
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null, confirm: agreeing(lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves }))) })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

const FEN = 'r1b3k1/p1p2ppp/3p4/2pP2rP/2P1Pp1q/3B1Q2/P1P2P2/R1R2KN1 w - - 6 23';
const E5: [number, string[]] = [-65, ['e4e5', 'c8g4', 'f3f4', 'a8e8', 'f1e1', 'd6e5', 'f4g3', 'h4h5', 'e1d2', 'e5e4', 'c1e1']];
const KE1: [number, string[]] = [-178, ['f1e1', 'g5g1', 'e1d2', 'g1c1', 'a1c1', 'a8b8', 'c1e1', 'f7f6']];
const RAB1: [number, string[]] = [-221, ['a1b1', 'h4h2', 'f1e2', 'c8g4', 'f3g4', 'g5g4', 'g1f3', 'h2h5']];

describe('the best try, with the next best a real point behind', () => {
  it('e5 on the line board: nothing else comes close, Ke1 about a pawn worse', () => {
    const t = said(FEN, [E5, KE1, RAB1]);
    expect(t).toContain("e5 is the engine's own choice here, and they stay a little better.");
    expect(t).toContain('Nothing else comes close to e5: Ke1, the next best, is about a pawn worse for you.');
  });
  it('control: the next best within half a pawn — only the choice is said', () => {
    const t = said(FEN, [E5, [-110, KE1[1]], RAB1]);
    expect(t).toContain("e5 is the engine's own choice here, and they stay a little better.");
    expect(t.some((x) => /Nothing else comes close/.test(x))).toBe(false);
  });
});
