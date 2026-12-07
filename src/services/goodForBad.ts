// THE GOOD KNIGHT FOR THE BAD BISHOP (his "no need for Nxd7: White's knight
// is good, Black's bishop bad"): the side to move can take a bishop with an
// advanced knight in an even trade (the legal exchange wins nothing), and that
// bishop is bad — three or more of its own pawns stand on its colour, one of
// them in the centre. The trade would swap a good piece for a poor one. Pure
// (chess.js and the legal exchange read). Data only; `teachingSentence` words it.
import { Chess, type Color, type Square } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';

export interface GoodForBad { side: Color; knight: Square; bishop: Square; capture: string; pawns: string[] }

const light = (sq: string): boolean => (sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 0;

export function goodForBad(fen: string): GoodForBad | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck() || c.isGameOver()) return null;
  const side = c.turn();
  const them: Color = side === 'w' ? 'b' : 'w';
  for (const m of c.moves({ verbose: true })) {
    if (m.piece !== 'n' || m.captured !== 'b') continue;
    // An advanced knight: in the other side's half of the board.
    const r = Number(m.from[1]);
    if (side === 'w' ? r < 5 : r > 4) continue;
    // An even trade, not a free piece.
    if (legalSeeGainFor(fen, m.to, side) > 0) continue;
    const colour = light(m.to);
    const pawns = c.board().flat().flatMap((x) => (x && x.type === 'p' && x.color === them && light(x.square) === colour ? [x.square as string] : []));
    if (pawns.length < 3 || !pawns.some((p) => p[0] === 'd' || p[0] === 'e')) continue;
    return { side, knight: m.from, bishop: m.to, capture: m.san, pawns };
  }
  return null;
}
