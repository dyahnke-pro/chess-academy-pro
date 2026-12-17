// v6b F14 (Sicilian ply 46): "take the guard first" must let them take back
// before the second capture is tested — Qxg6 …hxg6 leaves g7 guarded by the king.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { boardIdeaLessons } from './boardIdeaLessons';

const lessonAfter = (fenBefore: string, san: string) => {
  const c = new Chess(fenBefore); c.move(san);
  return boardIdeaLessons(fenBefore, san, c).filter((l) => l.id === 'guard-first');
};

describe('guard-first answers the take-back', () => {
  it('no Qxg6-then-Nxg7 order after …Qg6 (the queen is taken back)', () => {
    expect(lessonAfter('bnBr1rk1/5ppp/1pq5/1N2pN2/Pb2P3/6QP/2P2PP1/R2R2K1 b - - 1 23', 'Qg6')).toEqual([]);
  });
  it('control: Bxc6 first, then Nxe5, still fires in the Ruy Lopez', () => {
    const l = lessonAfter('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', 'd6');
    expect(l.length).toBe(0); // …d6 guards e5: nothing to take first
    const m = lessonAfter('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', 'a6');
    expect(m[0]).toMatchObject({ owner: 'w', first: 'Bxc6', then: 'Nxe5' });
  });
});

import { renderBoardIdeaLesson } from './teachingSentence';
describe('guard-first is never an order to the student for their move', () => {
  it('their available order is said as theirs', () => {
    const c = new Chess('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3'); c.move('a6');
    const l = boardIdeaLessons('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', 'a6', c).find((x) => x.id === 'guard-first')!;
    for (const key of ['a', 'b', 'c', 'd']) {
      const t = renderBoardIdeaLesson(l, 'b', key);
      expect(t).not.toMatch(/^Mind the move order: take/);
      expect(t).toMatch(/[Tt]hem|Their/);
    }
    expect(renderBoardIdeaLesson(l, 'w', 'a')).toMatch(/Bxc6/);
  });
});
