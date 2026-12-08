// mutualTie — TIED BOTH WAYS (Danya build, 2026-12-07).
//
// His "the rook guards b7, but White's queen is equally tied to it": their
// queen alone hits a pawn of yours that only your rook guards. Your rook
// cannot leave the pawn, but their queen cannot leave it either — the moment
// it goes, the rook is free. The tie cuts both ways, so neither side is worse
// for it. Existing reads do not cover it: `tiedDefender` names the guard a
// move ties down (one way), `pictureLedger` the pieces tied to a pawn held only
// by pieces. None weighs the attacker's tie against the guard's.
//
// chess.js and the legal exchange only. A pawn (not a passer race, any rank)
// that the other side's queen is the only unit to attack and the owner's rook
// the only unit to guard, all three on the pawn's file; with the rook taken off the board the queen's
// capture wins the pawn, with the rook on it wins nothing.
import { Chess, type Color, type Square } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';

export interface MutualTie { owner: Color; pawn: Square; rook: Square; queen: Square }

export function mutualTie(fen: string): MutualTie[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  if (c.inCheck()) return [];
  const out: MutualTie[] = [];
  for (const p of c.board().flat()) {
    if (!p || p.type !== 'p') continue;
    const owner = p.color;
    const enemy: Color = owner === 'w' ? 'b' : 'w';
    const atk = c.attackers(p.square, enemy);
    if (atk.length !== 1 || c.get(atk[0])?.type !== 'q') continue;
    const guards = c.attackers(p.square, owner);
    if (guards.length !== 1 || c.get(guards[0])?.type !== 'r') continue;
    // One file: the queen in front of the pawn, the rook behind it (his b3,
    // b7, b8). A rook guarding from the side is doing its own job.
    if (atk[0][0] !== p.square[0] || guards[0][0] !== p.square[0]) continue;
    // A rook still in its corner has not been tied: it has not moved at all.
    if (['a1', 'h1', 'a8', 'h8'].includes(guards[0])) continue;
    if (legalSeeGainFor(fen, p.square, enemy) > 0) continue;
    const without = new Chess(fen);
    without.remove(guards[0]);
    if (legalSeeGainFor(without.fen(), p.square, enemy) <= 0) continue;
    out.push({ owner, pawn: p.square, rook: guards[0], queen: atk[0] });
  }
  return out;
}
