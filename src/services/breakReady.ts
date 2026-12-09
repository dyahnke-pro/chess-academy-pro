// IS THEIR BREAK READY? (David 2026-12-04, from his speedruns: "c6 — the
// motivation is to prepare d5, but the d5-square is well defended by three of
// your pieces"). After a move that makes a pawn push to a square possible next
// move, count who controls that square: the pushing side's guards against the
// other side's attackers. Pure chess.js — a count, never an engine claim.
import { Chess, type Square, type Color } from 'chess.js';
import { sideToMoveAs } from './threatOut';

export interface BreakCount {
  /** The square the pawn would push to. */
  square: string;
  /** The push, SAN, as the pushing side would play it. */
  push: string;
  /** Guards of the pushing side on that square, and the other side's hits. */
  support: number;
  against: number;
}


/** The pawn pushes to a centre square the side to move after `san` could
 *  answer — read for the side that just moved (their next move). */
function breakAfter(fenBefore: string, san: string): BreakCount[] {
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return []; }
  const mover: Color = c.turn();
  let mv;
  try { mv = c.move(san); } catch { return []; }
  // The mover's pushes as if it were their turn again.
  const again = sideToMoveAs(c.fen(), mover);
  if (!again) return [];
  const next = new Chess(again);
  const other: Color = mover === 'w' ? 'b' : 'w';
  const out: BreakCount[] = [];
  for (const m of next.moves({ verbose: true })) {
    if (m.piece !== 'p' || m.captured || !'cdef'.includes(m.to[0])) continue;
    const rank = Number(m.to[1]);
    if (mover === 'w' ? rank < 4 || rank > 5 : rank > 5 || rank < 4) continue;
    // Only a push this move newly supports: the moved piece must guard the
    // square now (the "prepares" of "c6 prepares d5").
    if (!c.attackers(m.to as Square, mover).includes(mv.to as Square)) continue;
    out.push({ square: m.to, push: m.san, support: c.attackers(m.to as Square, mover).length, against: c.attackers(m.to as Square, other).length });
  }
  return out;
}

/** The count from the student's seat, when it says the break is not ready
 *  yet: their guards fewer than the student's attackers. Their move only. */
export function breakNotReady(fenBefore: string, san: string, student: Color): (BreakCount & { san: string }) | null {
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return null; }
  if (c.turn() === student) return null;
  const b = breakAfter(fenBefore, san).find((x) => x.against > x.support);
  return b ? { ...b, san } : null;
}

/** THE LEVER THAT IS SHUT (Builder C, r4, his "at least White is not
 *  susceptible to f4" after …g5): a pawn of `side` still on its home rank
 *  whose two-square push lands where TWO pawns of the other side cover it —
 *  the pawns it would strike both guard the square, so the lever is no break.
 *  Read on the board, from move 8, the square empty and the road clear. */
export interface LeverShut { side: Color; pawn: string; square: string; by: [string, string] }
export function leversShut(fen: string): LeverShut[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  if (Number(fen.split(' ')[5] ?? '1') < 8) return [];
  const out: LeverShut[] = [];
  for (const side of ['w', 'b'] as Color[]) {
    const them: Color = side === 'w' ? 'b' : 'w';
    const home = side === 'w' ? 2 : 7; const dir = side === 'w' ? 1 : -1;
    for (const f of 'bcdefg') {
      const from = `${f}${home}` as Square;
      const p = c.get(from);
      if (!p || p.type !== 'p' || p.color !== side) continue;
      const mid = `${f}${home + dir}` as Square; const to = `${f}${home + 2 * dir}` as Square;
      if (c.get(mid) || c.get(to)) continue;
      const strikes = [-1, 1].map((d) => `${String.fromCharCode(f.charCodeAt(0) + d)}${home + 3 * dir}` as Square);
      if (!strikes.every((sq) => { const q = c.get(sq); return !!q && q.type === 'p' && q.color === them; })) continue;
      out.push({ side, pawn: from, square: to, by: [strikes[0], strikes[1]] });
    }
  }
  return out;
}
