// THE ATTACKER TRADED OFF AS IT ARRIVES (mirror PmStO-m1Eu4 #73, "…Ne5
// answers Nc4 by trading it off"): in the engine's best line on the board, the
// mover's first move meets the other side's next piece the moment it lands —
// it lands on a square where it hits one of the mover's pawns, as one of two
// or more attackers of it, and the mover's next move takes it for a piece of
// the same worth. Read off the line's own boards (chess.js); the line is the
// engine's read of the board. Pure.
import { Chess, type Color, type Square } from 'chess.js';
import { withMover } from '../utils/sideToMove';
import { MATERIAL_VALUE } from './pieceValues';

const VAL = MATERIAL_VALUE;

export interface LineTradeOff {
  /** The line's first three moves, in SAN. */
  first: string; arrives: string; takes: string;
  /** The arriving piece (its kind) and the square it lands on. */
  piece: string; square: string;
  /** The mover's pawn it hits, and every piece of its side hitting that pawn then. */
  /** Every such pawn with the most attackers (each hit by the same count). */
  pawns: string[]; attackers: Array<{ piece: string; square: string }>;
  side: Color;
}

function hitters(c: Chess, target: string, by: Color): Array<{ piece: string; square: string }> {
  const fFen = withMover(c.fen(), by) ?? '';
  let x: Chess;
  try { x = new Chess(fFen); } catch { return []; }
  return x.moves({ verbose: true }).filter((m) => m.to === target && m.captured).map((m) => ({ piece: m.piece, square: m.from }));
}

export function lineTradeOff(fen: string, line: readonly string[]): LineTradeOff | null {
  if (line.length < 3) return null;
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const side = c.turn();
  const them: Color = side === 'w' ? 'b' : 'w';
  const uci = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  let m0; let m1; let m2;
  try { m0 = c.move(uci(line[0])); } catch { return null; }
  if (m0.captured) return null;
  try { m1 = c.move(uci(line[1])); } catch { return null; }
  if (m1.captured || m1.piece === 'p' || m1.piece === 'k') return null;
  // where it lands it hits a pawn of the mover's, as one of two or more attackers
  const pawns = c.board().flat().filter((p) => p && p.type === 'p' && p.color === side) as Array<{ square: Square }>;
  let best: { pawns: string[]; attackers: Array<{ piece: string; square: string }> } | null = null;
  for (const p of pawns) {
    const a = hitters(c, p.square, them);
    if (a.length < 2 || !a.some((x) => x.square === m1.to)) continue;
    if (best && a.length === best.attackers.length) best.pawns.push(p.square);
    else if (!best || a.length > best.attackers.length) best = { pawns: [p.square], attackers: a };
  }
  if (!best) return null;
  try { m2 = c.move(uci(line[2])); } catch { return null; }
  if (m2.to !== m1.to || !m2.captured || VAL[m2.piece] !== VAL[m2.captured]) return null;
  return { first: m0.san, arrives: m1.san, takes: m2.san, piece: m1.piece, square: m1.to, pawns: best.pawns.sort(), attackers: best.attackers, side };
}
