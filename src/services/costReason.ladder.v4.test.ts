// The ladder (mirror 26ZXZEiudhA #143): after …h1=Q b5, the queen and rook
// take turns to check (…Qe1+ Kd3 …Rc3+ Kd4 …Qe3+ Kd5 …Rc5#). Controls: a mate
// with one piece checking twice in a row, and a mate with a quiet move, are no
// ladder.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { mateMethod, type ReasonPly } from './costReason';
import { renderAllowedClause } from './teachingSentence';

const plies = (fen: string, sans: string[]): ReasonPly[] => {
  const c = new Chess(fen);
  return sans.map((s) => { const fenBefore = c.fen(); const m = c.move(s); return { san: m.san, uci: m.from + m.to + (m.promotion ?? ''), fenBefore, fenAfter: c.fen(), moverColor: m.color === 'w' ? 'white' : 'black' }; });
};

describe('the ladder method of a mating line', () => {
  it('the row line: queen and rook take turns', () => {
    const c = new Chess('6k1/4p3/8/5Pp1/1P6/5P2/1R1K3p/2r5 b - - 2 39');
    c.move('h1=Q'); c.move('b5');
    const p = plies(c.fen(), ['Qe1+', 'Kd3', 'Rc3+', 'Kd4', 'Qe3+', 'Kd5', 'Rc5#']);
    expect(mateMethod(p)).toBe('ladder');
    expect(renderAllowedClause({ whom: 'you', sans: ['…Qe1+'], lineWords: 'you play …Qe1+ and, three moves later, you play …Rc5#', won: null, mate: true, saysMate: true, trusted: true, method: 'ladder' }))
      .toMatch(/with your queen and rook taking turns to check: the ladder mate/);
  });
  const fake = (sans: string[]): ReasonPly[] => sans.map((san, k) => ({ san, uci: '', fenBefore: '', fenAfter: '', moverColor: k % 2 === 0 ? 'white' : 'black' }));
  it('control: the queen checks twice in a row — no ladder', () => {
    expect(mateMethod(fake(['Qh5+', 'Kg8', 'Qh7+', 'Kf8', 'Qh8#']))).toBe(null);
  });
  it('control: a quiet move in the line — no ladder', () => {
    expect(mateMethod(fake(['Rd1', 'Kh7', 'Qh5+', 'Kg8', 'Rd8#']))).toBe(null);
  });
});
