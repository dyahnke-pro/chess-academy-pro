import { describe, it, expect } from 'vitest';
import { namedMarks } from './learnBoardTeaching';
import { namedLineMarks } from './namedLineMarks';
import { extractMentionedSans } from './arrowEngine';

// Review marks with the mirror key (locked game -FRuDd_oXz4, builder 12):
// each named move gets its arrow on the board it is played on. Boards and
// sentences are the walk's own.
const pairs = (cs: ReadonlyArray<{ from: string; to: string }>): string[] => cs.map((c) => `${c.from}${c.to}`);
const B41 = 'r1b2rk1/p1p3pp/3p4/2pP1p1P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 w - - 0 21';
const A41 = 'r1b2rk1/p1p3pp/3p4/2pP1P1P/2P2p1q/3B1Q2/P1P2PK1/R4RN1 b - - 0 21';
const B61 = '5k2/p1p2r2/3pQ1Rp/2pPr3/2P2ppq/7N/P1P2P2/5K1R w - - 4 31';
const A61 = '2Q2k2/p1p2r2/3p2Rp/2pPr3/2P2ppq/7N/P1P2P2/5K1R b - - 5 31';
const B28 = 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 b - - 2 14';
const A28 = 'r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15';

describe('the alternative whose piece has since moved', () => {
  it('ply 41: "The next best, e5" after exf5 is drawn on the board before, as a one-ply line', () => {
    const m = namedMarks('The next best, e5, gives up about two pawns.', A41, 'w', B41);
    expect(m.lines.map((l) => pairs(l.plies))).toEqual([['e4e5']]);
    expect(m.lines[0].plies[0].fen).toBe(B41);
    const drawn = namedLineMarks('The next best, e5, gives up about two pawns.', A41, B41, 'white');
    expect(drawn.lines.map((l) => l.moves.map((x) => `${x.from}${x.to}`))).toEqual([['e4e5']]);
  });
  it('control: an alternative whose piece still stands stays one arrow on the board shown', () => {
    const m = namedMarks('Rxh6 was stronger.', A61, 'w', B61);
    expect(m.lines).toEqual([]);
    expect(pairs(m.onScreen)).toEqual(['g6h6']);
  });
});

describe('a move weighed against another after "to"', () => {
  it('ply 61: "next to Rxh6" names the rook move', () => {
    expect(extractMentionedSans('The straightforward Qc8+ comes with check, yet it gives up about two pawns next to Rxh6.')).toContain('Rxh6');
    const m = namedMarks('The straightforward Qc8+ comes with check, yet it gives up about two pawns next to Rxh6.', A61, 'w', B61);
    expect(pairs(m.onScreen)).toContain('g6h6');
  });
  it('control: a bare square after "to" is a square', () => {
    expect(extractMentionedSans('The bishop went from d6 to b4.')).toEqual([]);
  });
});

describe('a line that goes on from the last sentence', () => {
  const text = 'f4 takes the pawn guard away from your bishop on e3. The line opens with …exf4 gxf4 and then …f5: if you take with exf5, …Qxe3 takes the bishop, but fxg6 takes their knight on g6 in return.';
  it('ply 28: the line is read after f4, every ply on its own board', () => {
    const m = namedMarks(text, A28, 'w', B28);
    expect(m.lines.map((l) => pairs(l.plies))).toEqual([['f2f4', 'e5f4', 'g3f4', 'f7f5', 'e4f5', 'e7e3', 'f5g6']]);
  });
  it('control: a sentence whose first move plays on the board shown starts there', () => {
    const m = namedMarks('f4 takes the pawn guard away. Nf3 brings the knight back.', A28, 'w', B28);
    expect(m.lines).toEqual([]);
    expect(pairs(m.onScreen)).toEqual(['f2f4', 'g1f3']);
  });
});
