// TRADE WHEN AHEAD (his "a piece and two pawns up, simplify rather than risk
// it", "with an extra piece, trading queens is simplest"): the side to move is
// at least a piece up on material, and it has captures that trade a piece of
// its own for one of theirs evenly (the legal exchange neither wins nor loses
// on the square). Each trade brings the won ending closer and takes away the
// other side's counterplay. Pure (chess.js and the legal exchange read). Data
// only; `teachingSentence` words it.
import { Chess, type Color } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';
import { sideMaterial, MATERIAL_VALUE } from './pieceValues';
import { leadUpWords } from './exchangeLedger';

export interface SimplifyAhead { side: Color; lead: number; leadWords: string; trades: string[]; queenTrade: boolean }

export const SIMPLIFY_LEAD = 3;

export function simplifyAhead(fen: string): SimplifyAhead | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck() || c.isGameOver()) return null;
  const side = c.turn();
  const them: Color = side === 'w' ? 'b' : 'w';
  const lead = sideMaterial(fen, side) - sideMaterial(fen, them);
  if (lead < SIMPLIFY_LEAD) return null;
  const trades: string[] = [];
  let queenTrade = false;
  for (const m of c.moves({ verbose: true })) {
    if (!m.captured || m.captured === 'p' || m.piece === 'p' || m.piece === 'k') continue;
    // An even trade: the piece taken is worth what the taker risks, and the
    // exchange on the square comes out level.
    if (MATERIAL_VALUE[m.captured] !== MATERIAL_VALUE[m.piece]) continue;
    if (legalSeeGainFor(fen, m.to, side) !== 0) continue;
    trades.push(m.san);
    if (m.captured === 'q') queenTrade = true;
  }
  if (trades.length === 0) return null;
  const leadWords = leadUpWords(fen, side);
  if (!leadWords) return null;
  return { side, lead, leadWords, trades, queenTrade };
}
