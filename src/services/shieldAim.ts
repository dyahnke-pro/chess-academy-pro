// TWO PIECES AIMED AT THE KING'S PAWN (danya b3r7, OE2pJpVVzYw#114: "the bishop
// and the queen are both aimed at the h7 pawn"): a pawn next to the king is
// hit by two pieces of the other side, one of them through its own piece in
// front (an x-ray that opens when that piece moves). Read on the board as it
// stands (the side to move is the attacker). Pure: chess.js and the x-ray reader.
import { Chess, type Color } from 'chess.js';
import { findXrays } from './positionReadingService';
import { occupant } from '../utils/occupant';

export interface ShieldAim { attacker: Color; pawn: string; direct: { piece: string; square: string }; behind: { piece: string; square: string; through: string } }

// The x-ray half is the one x-ray reader (`findXrays({ ready, shieldPawn })`,
// dedupe 2026-12-09); this read adds the direct attacker beside it.
export function shieldAim(fen: string): ShieldAim | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  const me = b.turn(); const them: Color = me === 'w' ? 'b' : 'w';
  for (const x of findXrays(fen, me, { ready: true, shieldPawn: true })) {
    if (x.targetPiece !== 'p') continue;
    const direct = b.attackers(x.target, me).filter((s) => s !== x.slider).map((s) => ({ piece: occupant(b, s).type as string, square: s as string }));
    if (direct.length === 0 || b.get(x.target)?.color !== them) continue;
    return { attacker: me, pawn: x.target, direct: direct[0], behind: { piece: x.sliderPiece, square: x.slider, through: x.blocker } };
  }
  return null;
}
