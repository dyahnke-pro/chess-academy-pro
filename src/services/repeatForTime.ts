// repeatForTime — THE CHECK THAT BUYS TIME (Danya build, 2026-12-07).
//
// His "Nd6+ can be repeated once to gain time on the clock": the side to move
// is winning, and it has a check that loses nothing and can be undone with
// check after every reply — the piece checks, the king steps, the piece goes
// back with check. Playing it once costs nothing on the board and buys time.
// Existing reads do not cover it: `repeatingChecks.perpetualCheck` needs the
// checks to be forced forever (here the king can step out of them after the
// second check) and is silent when the checking side is winning anyway.
//
// chess.js and the engine's score the surface hands in. The check: a piece
// (not the king, not a capture) that stands safe on its new square (the other
// side's legal exchange there wins nothing); after every legal reply the
// piece can step straight back to where it came from, and that step is check.
import { Chess, type Color, type Square } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';
import { winningAnyway } from './repeatingChecks';
import type { ReplyLine } from './bothSaved';

export interface RepeatForTime { side: Color; check: string; back: string; from: Square; to: Square }

export function repeatForTime(fen: string, replies: readonly ReplyLine[]): RepeatForTime | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const side = c.turn();
  if (c.inCheck() || !winningAnyway(replies, side)) return null;
  const enemy: Color = side === 'w' ? 'b' : 'w';
  for (const m of c.moves({ verbose: true })) {
    if (m.piece === 'k' || m.captured || m.promotion || !m.san.includes('+')) continue;
    const a = new Chess(fen);
    a.move(m.san);
    if (a.isCheckmate()) continue;
    if (legalSeeGainFor(a.fen(), m.to, enemy) > 0) continue;
    let back: string | null = null;
    let ok = true;
    for (const r of a.moves({ verbose: true })) {
      const b = new Chess(a.fen());
      b.move(r.san);
      let bm;
      try { bm = b.move({ from: m.to, to: m.from }); } catch { ok = false; break; }
      if (!bm.san.includes('+')) { ok = false; break; }
      back = bm.san;
    }
    if (ok && back) return { side, check: m.san, back, from: m.from, to: m.to };
  }
  return null;
}
