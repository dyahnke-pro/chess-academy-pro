// Builder 19, video 2 (6si_sctYAS0): false sentences at their computers.
import { describe, it, expect } from 'vitest';
import { readBoardAll } from './boardComputers';

const line = (cp: number, uci: string) => ({ evaluation: cp, mate: null, moves: uci.split(' ') });

describe('situationLesson: "finish development first" yields to a decisive other plan', () => {
  // Ply 33, d5: White is far ahead (depth 20: …Na5 Rb6 +7.1 is Black's best),
  // the win is the attack, not the minors at home.
  const PLY33 = 'r4b1r/p2k2pp/1qn1Rn2/6N1/2pP4/8/2P2PPP/RNBQ2K1 w - - 1 17';
  const develop = (lines: ReturnType<typeof line>[] | null) => readBoardAll('situationLesson', { fenBefore: PLY33, san: 'd5', student: 'w', lines })
    .filter((f) => /Finish development first/.test(f.text));
  it('held on the decisive read', () => {
    expect(develop([line(712, 'c6a5 e6b6 a7b6'), line(797, 'a8d8 e6c6 b6b7')])).toEqual([]);
  });
  it('control: said with no read, and on a read that is not decisive', () => {
    expect(develop(null).length).toBe(1);
    expect(develop([line(120, 'c6a5 e6b6 a7b6'), line(150, 'a8d8 e6c6 b6b7')]).length).toBe(1);
  });
});
