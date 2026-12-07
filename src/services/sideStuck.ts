// THE SIDE NEARLY STUCK (his "Black is nearly stuck: only the queen can
// move", "the knight on d7 cannot move"): of one side's knights, bishops,
// rooks and queens, at most one has a move that does not lose material —
// every other piece move walks into a capture the legal exchange wins. Read
// on the board as it stands, either side (asked as if to move); never for a
// side in check (its moves are chosen for it). Pawn moves are counted apart.
// Pure (chess.js and the legal exchange read). Data only; `teachingSentence`
// words it.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { legalSeeGainFor, asIfToMove } from './positionReadingService';

export interface SideStuck {
  side: Color;
  /** The side's knights, bishops, rooks and queens. */
  pieces: Array<{ square: Square; piece: PieceSymbol }>;
  /** The pieces that still have a move that loses nothing (zero or one). */
  free: Array<{ square: Square; piece: PieceSymbol }>;
  /** Safe pawn moves the side still has. */
  pawnMoves: number;
}

/** A side counts as stuck from this many pieces (a lone piece is not "stuck"). */
export const STUCK_MIN_PIECES = 3;

export function sideStuck(fen: string, side: Color): SideStuck | null {
  const asIf = asIfToMove(fen, side);
  if (!asIf) return null;
  let c: Chess;
  try { c = new Chess(asIf); } catch { return null; }
  if (c.isGameOver() || c.inCheck()) return null;
  const other: Color = side === 'w' ? 'b' : 'w';
  const pieces = c.board().flat().filter((x): x is NonNullable<typeof x> => !!x && x.color === side && x.type !== 'p' && x.type !== 'k')
    .map((x) => ({ square: x.square, piece: x.type }));
  if (pieces.length < STUCK_MIN_PIECES) return null;
  const safeFrom = new Set<string>();
  let pawnMoves = 0;
  for (const m of c.moves({ verbose: true })) {
    if (m.piece === 'k') continue;
    const after = new Chess(asIf);
    try { after.move(m.san); } catch { continue; }
    if (legalSeeGainFor(after.fen(), m.to, other) > 0) continue;
    if (m.piece === 'p') { pawnMoves++; continue; }
    safeFrom.add(m.from);
  }
  const free = pieces.filter((p) => safeFrom.has(p.square));
  if (free.length > 1) return null;
  return { side, pieces, free, pawnMoves };
}
