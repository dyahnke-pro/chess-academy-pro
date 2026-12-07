// THE EARLY QUEEN, EXPOSED — `queenChased` read one move ahead, on gold
// boards: the Alapin …Qxd5 queen (his "the d5 queen is exposed and White can
// harass it": c4 hits it with tempo) and a board where no developing move
// hits an early queen.
import { describe, it, expect } from 'vitest';
import { readBoardAll } from './boardComputers';

const ALAPIN = ['e4', 'c5', 'c3', 'd5', 'exd5', 'Qxd5'];

describe('queen exposed', () => {
  it('after …Qxd5 in the Alapin, c4 hits the early queen with tempo (KNw)', () => {
    const fs = readBoardAll('queenChased', { history: ALAPIN.slice(0, 5), fenBefore: 'rnbqkbnr/pp2pppp/8/2pP4/8/2P5/PP1P1PPP/RNBQKBNR b KQkq - 0 3', san: 'Qxd5', student: 'w' });
    const t = fs.map((f) => f.text).join(' | ');
    expect(t).toMatch(/Their queen on d5 is (out early|exposed)/);
    expect(t).toMatch(/c4/);
    expect(fs[0]?.seat).toBe('student');
  });
  it('no early queen, nothing said: 1.e4 e5 2.Nf3', () => {
    const fs = readBoardAll('queenChased', { history: ['e4', 'e5'], fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', san: 'Nf3', student: 'w' });
    expect(fs.length).toBe(0);
  });
});
