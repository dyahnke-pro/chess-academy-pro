// kingDefender — THEIR KING STEPPED IN TO GUARD A PAWN, AND A KING IS A POOR
// DEFENDER (David 2026-12-06, WO-DANYA-SHAPE's first game, 6si_sctYAS0 11:42:
// after …Kf7 "an attempt to defend the pawn on e6, but it's futile — the king
// is not a good defender in these kinds of positions", and Ng5+ forks the king
// and e6).
//
// Read on the board the student moves on: their last move was a KING move;
// after it the king guards a pawn or piece of theirs the student attacks, and
// before it did not. PROVEN: one of the engine's own top moves is a check —
// the check is what turns a king's guard into nothing. The facts lead to the
// check; the check is never named.
//
// PURE: chess.js.
import { Chess, type Color, type Square } from 'chess.js';
import { squaresProof, type Proof } from './proof';
import { renderKingDefender } from './teachingSentence';
import { PIECE_NAMES } from '../types/tacticTypes';

export interface KingDefender {
  key: string;
  text: string;
  squares: string[];
  proof: Proof | null;
}

/** `fenBefore`: the board their king moved on; `fen`: the student to move. */
export function kingDefender(fenBefore: string, fen: string, student: Color, engineFirstMoves: readonly string[]): KingDefender | null {
  let before: Chess; let now: Chess;
  try { before = new Chess(fenBefore); now = new Chess(fen); } catch { return null; }
  if (now.turn() !== student) return null;
  const them: Color = student === 'w' ? 'b' : 'w';
  const king = now.board().flat().find((p) => p?.type === 'k' && p.color === them);
  const kingWas = before.board().flat().find((p) => p?.type === 'k' && p.color === them);
  if (!king || !kingWas || king.square === kingWas.square) return null;
  // PROVEN: the engine wants a check.
  const checks = now.moves({ verbose: true }).filter((m) => m.san.includes('+'));
  if (!checks.some((m) => engineFirstMoves.includes(`${m.from}${m.to}${m.promotion ?? ''}`))) return null;
  // What the king guards now, that the student attacks, and it did not guard before.
  for (const row of now.board()) for (const cell of row) {
    if (!cell || cell.color !== them || cell.type === 'k') continue;
    const sq = cell.square as Square;
    if (!now.attackers(sq, them).includes(king.square as Square)) continue;
    if (before.attackers(sq, them).includes(kingWas.square as Square)) continue;
    if (now.attackers(sq, student).length === 0) continue;
    const text = renderKingDefender({ kingSq: king.square, guarded: sq, piece: PIECE_NAMES[cell.type] });
    const squares = [king.square, sq];
    return { key: `king-defender:${sq}`, text, squares, proof: squaresProof(text, squares) };
  }
  return null;
}
