// THE GOOD KNIGHT FOR THE BAD BISHOP (his "no need for Nxd7: White's knight
// is good, Black's bishop bad"): the side to move can take a bishop with an
// advanced knight in an even trade (the legal exchange wins nothing), and that
// bishop is bad by the one piece-quality read (`findPieceQuality`'s
// 'bad-bishop': hemmed in behind its own pawns). The trade would swap a good
// piece for a poor one. Data only; `teachingSentence` words it.
import { Chess, type Color, type Square } from 'chess.js';
import { legalSeeGainFor, findPieceQuality } from './positionReadingService';

export interface GoodForBad { side: Color; knight: Square; bishop: Square; capture: string; pawns: string[] }

const light = (sq: string): boolean => (sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 0;

export function goodForBad(fen: string): GoodForBad | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck() || c.isGameOver()) return null;
  const side = c.turn();
  const them: Color = side === 'w' ? 'b' : 'w';
  const bad = new Set(findPieceQuality(fen).filter((n) => n.kind === 'bad-bishop' && n.color === them).map((n) => n.square));
  if (bad.size === 0) return null;
  for (const m of c.moves({ verbose: true })) {
    if (m.piece !== 'n' || m.captured !== 'b') continue;
    // An advanced knight: in the other side's half of the board.
    const r = Number(m.from[1]);
    if (side === 'w' ? r < 5 : r > 4) continue;
    // An even trade, not a free piece.
    if (legalSeeGainFor(fen, m.to, side) > 0) continue;
    if (!bad.has(m.to)) continue;
    // The pawns that hem it in, for the sentence: its own, on its colour.
    const colour = light(m.to);
    const pawns = c.board().flat().flatMap((x) => (x && x.type === 'p' && x.color === them && light(x.square) === colour ? [x.square as string] : []));
    return { side, knight: m.from, bishop: m.to, capture: m.san, pawns };
  }
  return null;
}
