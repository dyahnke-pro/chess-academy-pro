// THE GUARD THE MOVE TAKES AWAY, LEAVING ONLY THE KING (danya b3r6,
// KwbAHRLJ1RY#183: "Rb7 would defend the b5 pawn, but it leaves the d6 pawn
// without a defender"): the moved piece guarded a unit of its side that an
// enemy piece attacks; after the move it no longer does, and the king is the
// only guard left. The king is the worst defender — one more attacker and the
// unit falls. Pure: chess.js.
import { Chess, type Square } from 'chess.js';

export interface KingAloneGuard { mover: 'w' | 'b'; from: string; to: string; piece: string; square: string; unit: string; attacker: string; attackerPiece: string }

export function kingAloneGuard(fenBefore: string, san: string): KingAloneGuard | null {
  let b: Chess; let a: Chess; let m;
  try { b = new Chess(fenBefore); a = new Chess(fenBefore); m = a.move(san); } catch { return null; }
  if (m.piece === 'k') return null;
  const me = m.color; const them = me === 'w' ? 'b' : 'w';
  for (const row of a.board()) for (const cell of row) {
    if (!cell || cell.color !== me || cell.type === 'k' || cell.square === m.to) continue;
    const sq = cell.square as Square;
    const atk = a.attackers(sq, them);
    if (atk.length === 0) continue;
    if (!b.attackers(sq, me).includes(m.from as Square)) continue;
    const guards = a.attackers(sq, me);
    if (guards.length !== 1 || a.get(guards[0])?.type !== 'k') continue;
    return { mover: me, from: m.from, to: m.to, piece: m.piece, square: sq, unit: cell.type, attacker: atk[0], attackerPiece: a.get(atk[0])?.type ?? 'p' };
  }
  return null;
}
