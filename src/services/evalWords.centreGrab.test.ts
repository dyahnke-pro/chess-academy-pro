// A sound capture that breaks up a two-pawn centre says so (video 4 game 1:
// …Nxe4 against White's pawns on e4 and d4).
import { describe, it, expect } from 'vitest';
import { moveVerdictOf } from './evalWords';
import { renderMoveVerdict } from './teachingSentence';

const say = (fen: string, san: string, before: Array<[number, string]>, after: Array<[number, string]>): string | null => {
  const v = moveVerdictOf(fen, san, before.map(([evaluation, m]) => ({ evaluation, mate: null, moves: m.split(' ') })), after.map(([evaluation, m]) => ({ evaluation, mate: null, moves: m.split(' ') })));
  return v ? renderMoveVerdict({ ...v, piece: 'n', costWords: 'nothing', gapWords: null }, `…${san}`, 'your', 'k') : null;
};

describe('the grab that breaks up their centre', () => {
  it('…Nxe4 takes the e4 pawn of their e4+d4 centre', () => {
    const t = say('rnbq1rk1/ppp1ppbp/3p1np1/8/2BPP3/2N2N1P/PPP2PP1/R1BQK2R b KQ - 4 6', 'Nxe4',
      [[7, 'f6e4 c3e4 d6d5 c4d3 d5e4'], [44, 'c7c6 e1g1 d6d5 c4d3'], [46, 'a7a6 c4b3 b8c6 e1g1']],
      [[15, 'c4f7 f8f7 c3e4 d6d5 e4c5'], [-16, 'c3e4 d6d5 c4d3 d5e4'], [-144, 'a2a4 e4c3 b2c3']]);
    expect(t).toMatch(/takes their pawn on e4 and breaks up their (two-pawn|pawn) centre/);
  });
  it('control: a pawn grab with no two-pawn centre stays a plain grab', () => {
    const t = say('rnbq1rk1/ppp1ppbp/3p1np1/8/2B1P3/2N2N1P/PPP2PP1/R1BQK2R b KQ - 4 6', 'Nxe4',
      [[7, 'f6e4 c3e4 d6d5'], [44, 'c7c6 e1g1'], [46, 'a7a6 c4b3']],
      [[15, 'c4f7 f8f7 c3e4'], [-16, 'c3e4 d6d5'], [-144, 'a2a4 e4c3']]);
    expect(t ?? '').not.toMatch(/centre/);
  });
});
