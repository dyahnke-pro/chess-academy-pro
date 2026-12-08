// pushStopped — THE WING PUSH YOUR PAWN NOW MEETS (Danya build, 2026-12-07).
//
// His "…a5 is the natural answer to stop b4" and "if a3, …a5 makes b4 hard to
// arrange": a wing pawn move that puts a square the other side's pawn wanted
// to push to under its guard. Unsupported, the push now drops the pawn; with a
// pawn of theirs guarding it, the push only trades pawns. Existing reads do not
// cover it: `moveStops` stops a pin, kick, fork, check, a knight's square or
// the masters' opening break; `passantHold` is the push to the fourth rank
// beside a pawn at home. None reads a wing push taken away in the middlegame.
//
// chess.js only. The move is a pawn's non-capture on the a, b, g or h file.
// A square on a wing file that the moved pawn now guards and no pawn of the
// mover guarded before, empty, that a pawn of the other side reaches with one
// push (single, or double from home through an empty square). From move 8.
import { Chess, type Color, type Square } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';

export interface PushStopped { mover: Color; pawn: Square; square: Square; push: string; trades: boolean }

const WING = 'abgh';

function pawnGuards(c: Chess, sq: Square, side: Color): boolean {
  return c.attackers(sq, side).some((s) => c.get(s)?.type === 'p');
}

export function pushStopped(fenBefore: string, san: string): PushStopped | null {
  let before: Chess;
  try { before = new Chess(fenBefore); } catch { return null; }
  const c = new Chess(fenBefore);
  let mv;
  try { mv = c.move(san); } catch { return null; }
  if (mv.piece !== 'p' || mv.captured || mv.promotion || !WING.includes(mv.to[0])) return null;
  // Past the opening: a first-moves flank push is not a stop of their plan.
  if (Number(fenBefore.split(' ')[5] ?? '1') < 8) return null;
  const me = mv.color;
  const enemy: Color = me === 'w' ? 'b' : 'w';
  const dir = me === 'w' ? 1 : -1;
  const ahead = Number(mv.to[1]) + dir;
  const enemyDir = -dir;
  const enemyHome = enemy === 'w' ? 2 : 7;
  for (const df of [-1, 1]) {
    const fc = mv.to.charCodeAt(0) + df;
    if (fc < 97 || fc > 104 || !WING.includes(String.fromCharCode(fc))) continue;
    const file = String.fromCharCode(fc);
    const sq = `${file}${ahead}` as Square;
    if (ahead < 1 || ahead > 8 || c.get(sq)) continue;
    if (pawnGuards(before, sq, me)) continue;
    // Their pawn that reaches it with one push.
    const one = `${file}${ahead - enemyDir}` as Square;
    const two = `${file}${ahead - 2 * enemyDir}` as Square;
    let from: Square | null = null;
    const p1 = c.get(one);
    if (p1 && p1.type === 'p' && p1.color === enemy) from = one;
    else if (!p1) {
      const p2 = c.get(two);
      if (p2 && p2.type === 'p' && p2.color === enemy && Number(two[1]) === enemyHome) from = two;
    }
    if (!from) continue;
    // A pawn guard is not enough to trade: the whole exchange on the square
    // decides (lLkq 17…a5 after a3: b4 axb4 axb4 Nxb4, and the queen on d2
    // cannot take back through the knight on c3 — b4 drops a pawn).
    let trades = pawnGuards(c, sq, enemy);
    if (trades) {
      const t = new Chess(c.fen());
      try { t.move({ from, to: sq }); if (legalSeeGainFor(t.fen(), sq, me) > 0) trades = false; } catch { /* keep the pawn read */ }
    }
    return { mover: me, pawn: mv.to, square: sq, push: sq, trades };
  }
  return null;
}
