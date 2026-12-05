// IS THEIR BREAK READY? (David 2026-12-04, from his speedruns: "c6 — the
// motivation is to prepare d5, but the d5-square is well defended by three of
// your pieces"). After a move that makes a pawn push to a square possible next
// move, count who controls that square: the pushing side's guards against the
// other side's attackers. Pure chess.js — a count, never an engine claim.
import { Chess, type Square, type Color } from 'chess.js';

export interface BreakCount {
  /** The square the pawn would push to. */
  square: string;
  /** The push, SAN, as the pushing side would play it. */
  push: string;
  /** Guards of the pushing side on that square, and the other side's hits. */
  support: number;
  against: number;
}

const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];

/** The pawn pushes to a centre square the side to move after `san` could
 *  answer — read for the side that just moved (their next move). */
export function breakAfter(fenBefore: string, san: string): BreakCount[] {
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return []; }
  const mover: Color = c.turn();
  let mv;
  try { mv = c.move(san); } catch { return []; }
  // The mover's pushes as if it were their turn again.
  const parts = c.fen().split(' ');
  parts[1] = mover; parts[3] = '-';
  let next: Chess;
  try { next = new Chess(parts.join(' ')); } catch { return []; }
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

/** The sentence, from the student's seat, when the count says the break is
 *  not ready yet: their guards fewer than the student's attackers. */
export function breakNotReadyLine(fenBefore: string, san: string, student: Color): string | null {
  const c = new Chess(fenBefore);
  if (c.turn() === student) return null;
  const b = breakAfter(fenBefore, san).find((x) => x.against > x.support);
  if (!b) return null;
  return `Their ${san} prepares ${b.push}, but you hit ${b.square} ${NUM[b.against] ?? b.against} times to their ${NUM[b.support] ?? b.support} — the push isn't ready yet.`;
}
