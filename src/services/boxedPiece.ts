// THE PIECE A PAWN BOXES IN (danya b3r6, Nd2NeAbF3k8#78: "after d6 the
// bishop is almost trapped"): the move is a pawn that hits a knight or bishop
// (`pawnHit`, so a pawn they can simply take kicks nothing), and every square
// that piece can go to is covered by the mover — two exits or more, none
// safe. Not trapped (`trappedAt` says that): it may still trade itself or be
// saved by another move, but it has no square of its own left. Pure: chess.js.
import { Chess, type Square } from 'chess.js';
import { pawnHit, safeSquaresOf } from './trappedPiece';
import { sideToMoveAs } from './threatOut';

export interface BoxedPiece { mover: 'w' | 'b'; pawnTo: string; square: string; piece: string; exits: string[] }

export function boxedPiece(fenBefore: string, san: string): BoxedPiece | null {
  let c: Chess; let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return null; }
  const hit = pawnHit(c.fen(), { piece: m.piece, to: m.to, color: m.color, captured: m.captured });
  if (!hit || hit.trapped || (hit.type !== 'n' && hit.type !== 'b')) return null;
  const ownerFen = sideToMoveAs(c.fen(), m.color === 'w' ? 'b' : 'w');
  if (!ownerFen) return null;
  const probe = new Chess(ownerFen);
  if (probe.inCheck()) return null;
  const exits = probe.moves({ square: hit.square as Square, verbose: true });
  if (exits.length < 2) return null;
  // None of them safe: the one safe-square count (`trappedPiece.safeSquaresOf`).
  const sq = safeSquaresOf(c.fen(), hit.square, { unattacked: true });
  if (sq === null || sq.length > 0) return null;
  return { mover: m.color, pawnTo: m.to, square: hit.square, piece: hit.type, exits: [...new Set(exits.map((x) => x.to))].sort() };
}
