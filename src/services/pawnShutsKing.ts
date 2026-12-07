// pawnShutsKing — THE PAWN THAT TAKES A SQUARE FROM THE KING (Danya build, 2026-12-07).
//
// His "…h4 also keeps White's king off g3": in an ending, a quiet pawn move that
// takes a square from the enemy king — a square it could step to before and
// cannot after, because the pawn now guards it. Existing reads do not cover it:
// `kingBox` counts a rook's or queen's box around a bare king, `kingSquares`
// reads a king in check, `lineCalc` names squares a quiet move takes before a
// mate. None looks at a pawn shutting a king's square in a normal ending.
//
// chess.js only. Ending: no queens, each side at most two pieces besides pawns
// and the king. The move is a pawn's non-capture, non-promotion and gives no
// check. The squares taken are the enemy king's legal steps before (read as if
// it were their move) that the pawn's new square guards and that are no longer
// legal steps after.
import { Chess, type Color, type Square } from 'chess.js';
import { asIfToMove } from './positionReadingService';

export interface PawnShutsKing { mover: Color; pawn: Square; king: Square; squares: Square[] }

function kingSteps(fen: string, side: Color): Set<string> | null {
  const f = asIfToMove(fen, side);
  if (!f) return null;
  try {
    const c = new Chess(f);
    return new Set(c.moves({ verbose: true }).filter((m) => m.piece === 'k').map((m) => m.to));
  } catch { return null; }
}

function isEnding(c: Chess): boolean {
  const pieces = c.board().flat().filter((p): p is NonNullable<typeof p> => !!p);
  if (pieces.some((p) => p.type === 'q')) return false;
  for (const side of ['w', 'b'] as Color[]) {
    if (pieces.filter((p) => p.color === side && p.type !== 'p' && p.type !== 'k').length > 2) return false;
  }
  return true;
}

export function pawnShutsKing(fenBefore: string, san: string): PawnShutsKing | null {
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return null; }
  if (!isEnding(c)) return null;
  let mv;
  try { mv = c.move(san); } catch { return null; }
  if (mv.piece !== 'p' || mv.captured || mv.promotion || c.inCheck()) return null;
  const enemy: Color = mv.color === 'w' ? 'b' : 'w';
  const before = kingSteps(fenBefore, enemy);
  const after = kingSteps(c.fen(), enemy);
  if (!before || !after) return null;
  const file = mv.to.charCodeAt(0);
  const rank = Number(mv.to[1]) + (mv.color === 'w' ? 1 : -1);
  if (rank < 1 || rank > 8) return null;
  const guarded = [file - 1, file + 1]
    .filter((f) => f >= 97 && f <= 104)
    .map((f) => `${String.fromCharCode(f)}${rank}`);
  const squares = guarded.filter((s) => before.has(s) && !after.has(s)) as Square[];
  if (squares.length === 0) return null;
  const king = c.board().flat().find((p) => p?.type === 'k' && p.color === enemy)?.square;
  if (!king) return null;
  return { mover: mv.color, pawn: mv.to, king, squares };
}
