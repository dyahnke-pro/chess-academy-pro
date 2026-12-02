import { describe, expect, it } from 'vitest';
import { readEveryComputer } from './boardBundle';
import { readBoardAll } from './boardComputers';

// THE RUNNER-UP RULES OUT A DIFFERENT IDEA, NEVER THE SAME ONE TWICE (review
// walk of David's own speedrun game, 2026-12-02, around ply 30 — 15…Bxd2+, a
// check that wins a piece). The turn opened "The target is the hole on f4, not
// the hole on h4: four of your pieces can get at it, and only three of theirs
// can guard it", and the same board compares "the pawn on h2" with "the pawn
// on f2".
//
// The compare exists to answer the choice the student was weighing — the pawn
// you can win against the hole you can plant on. Like against like is the same
// idea said twice, and it reads as a decision they never had.
const PLY30 = '1r1q1rk1/Q4ppp/4p3/3np3/1b1nB3/5P2/PP1B1P1P/RN2K1R1 b Q - 0 15';

describe('the target compare names a different kind of target', () => {
  it('ply 30: not "the pawn on h2, not the pawn on f2", and never hole-vs-hole', () => {
    const facts = readEveryComputer({ fen: PLY30, student: 'b', lines: [], rating: 1800, history: [], priorMove: null, priorMoveSeat: null, priorLines: null });
    const text = readBoardAll('pictureTarget', { fen: PLY30, student: 'b', lines: [], facts }).map((f) => f.text).join(' ');
    expect(text).toMatch(/The target is/);
    expect(text).not.toMatch(/the pawn on [a-h][1-8], not the pawn on/);
    expect(text).not.toMatch(/the hole on [a-h][1-8], not the hole on/);
  });
});
