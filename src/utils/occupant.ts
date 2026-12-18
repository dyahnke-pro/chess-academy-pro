import type { Chess, Piece, Square } from 'chess.js';

/**
 * The piece standing on a square the caller has already proven occupied —
 * an attacker square, a square a move just landed on, a square read off the
 * board's own piece list. An empty square there is a broken invariant, so it
 * throws with the square named instead of failing later on `undefined.type`.
 */
export function occupant(board: Pick<Chess, 'get'>, square: Square): Piece {
  const piece = board.get(square);
  if (!piece) throw new Error(`occupant: no piece on ${square}`);
  return piece;
}
