// "Bites on granite" is a guarded pawn in the centre of the long diagonal,
// never one at its far end (Danya v4 26ZXZEiudhA game 1, 19…Bf6: the bishop
// owns e5 and d4; c3 guarded by b2 is not granite).
import { it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { boardIdeaLessons } from './boardIdeaLessons';

const ids = (fen: string, san: string): string[] => { const c = new Chess(fen); c.move(san); return boardIdeaLessons(fen, san, c).map((l) => l.id); };

it('19…Bf6: the c3 pawn at the end of the diagonal is no granite', () => {
  expect(ids('r5k1/2p1p3/1p4pp/p2Rbb2/5r2/1NP4P/PP3PP1/2K4R b - - 0 19', 'Bf6')).not.toContain('granite-bishop');
});

it('e3 behind d4 against the bishop on g7 is granite (control)', () => {
  expect(ids('rnbq1rk1/ppp1ppbp/3p2p1/8/2PP4/5N2/PP2PPPP/RNBQKB1R w KQ - 0 5', 'e3')).toContain('granite-bishop');
});
