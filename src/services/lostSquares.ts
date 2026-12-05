// WHAT THEIR MOVE GAVE UP (David 2026-12-04, from his Caro speedrun: "when a
// move like that is made, I consider its drawbacks — what squares does it no
// longer control?"). The squares the moved piece or pawn guarded from where it
// stood, that nothing of theirs guards now, and that a piece of the student's
// can step onto at once. Pure chess.js: no engine, no judgement of worth — the
// caller keeps the one the engine's reply actually uses.
import { Chess, type Square, type Color, type PieceSymbol } from 'chess.js';

export interface LostSquare {
  /** The square that lost its guard. */
  square: string;
  /** Their piece that moved, and where it came from. */
  piece: PieceSymbol;
  from: string;
  /** The student's move that lands there, SAN. */
  reach: string;
  text: string;
}

const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const SQUARES: Square[] = [];
for (const f of 'abcdefgh') for (let r = 1; r <= 8; r++) SQUARES.push(`${f}${r}` as Square);

/** The squares their last move left without a guard, each with the student's
 *  move that takes it. `fenBefore` is the board their move was made on. */
export function lostSquares(fenBefore: string, san: string, student: Color): LostSquare[] {
  let before: Chess; let after: Chess;
  try { before = new Chess(fenBefore); after = new Chess(fenBefore); } catch { return []; }
  const them: Color = student === 'w' ? 'b' : 'w';
  if (before.turn() !== them) return [];
  let mv;
  try { mv = after.move(san); } catch { return []; }
  const out: LostSquare[] = [];
  for (const sq of SQUARES) {
    if (sq === mv.from || sq === mv.to) continue;
    if (!before.attackers(sq, them).includes(mv.from as Square)) continue;
    if (after.attackers(sq, them).length > 0) continue;
    const occ = after.get(sq);
    if (occ && occ.color === student) continue;
    // A student's piece (not a pawn, not the king) steps on it now.
    const reach = after.moves({ verbose: true }).find((m) => m.to === sq && m.piece !== 'p' && m.piece !== 'k');
    if (!reach) continue;
    const who = NAME[mv.piece];
    const text = mv.piece === 'p'
      ? `Their ${mv.from[0]}-pawn moved up, so it no longer guards ${sq} — and your ${NAME[reach.piece]} can step in.`
      : `Their ${who} left ${mv.from}, and ${sq} lost its guard — your ${NAME[reach.piece]} can jump in.`;
    out.push({ square: sq, piece: mv.piece, from: mv.from, reach: reach.san, text });
  }
  return out;
}
