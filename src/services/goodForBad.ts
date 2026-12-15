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

/** The engine's top moves on the board (UCI first move, White's score). */
export interface GoodForBadRead { moves: readonly string[]; cp: number | null; mate: number | null }

/** IS THE VERDICT BORNE OUT? "No need for the capture" is a verdict, so it is
 *  said only with the engine's read of the board: never when the capture is
 *  the engine's own first choice, or stands within a third of a pawn of it. */
export function captureIsNoBargain(fen: string, capture: { from: string; to: string }, reads: readonly GoodForBadRead[]): boolean {
  if (reads.length === 0 || !reads[0].moves.length) return false;
  const uci = `${capture.from}${capture.to}`;
  const idx = reads.findIndex((r) => r.moves[0]?.slice(0, 4) === uci);
  if (idx === 0) return false;
  if (idx < 0) return true; // not among the engine's top moves at all
  const best = reads[0]; const mine = reads[idx];
  if (best.mate !== null || mine.mate !== null || best.cp === null || mine.cp === null) return best.mate !== null && mine.mate === null;
  const white = fen.split(' ')[1] === 'w';
  return (white ? best.cp - mine.cp : mine.cp - best.cp) >= 30;
}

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
