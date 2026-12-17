// The kicked knight's road names only squares it can stand on (Danya v4
// 26ZXZEiudhA game 1, 9…d5 Nc5: e6 is covered by the bishop on c8).
import { it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { boardIdeaLessons } from './boardIdeaLessons';

const kick = (fen: string, san: string) => { const c = new Chess(fen); c.move(san); return boardIdeaLessons(fen, san, c).find((l) => l.id === 'kick-route'); };

it('9…d5: the knight via c5 never "gets access" to e6, the bishop\'s square', () => {
  const l = kick('rnbq2k1/ppp1prb1/3p2pp/8/3PN3/2P2N1P/PP3PP1/R1BQK2R b KQ - 0 9', 'd5');
  if (l && l.id === 'kick-route') expect(l.reaches).not.toContain('e6');
});

it('with the c8 bishop gone, e6 is the knight\'s again (control)', () => {
  const l = kick('rn1q2k1/ppp1prb1/3p2pp/8/3PN3/2P2N1P/PP3PP1/R1BQK2R b KQ - 0 9', 'd5');
  expect(l && l.id === 'kick-route' ? l.reaches : []).toContain('e6');
});
