// THE POISONED-PAWN CHECK (David 2026-12-05, his Sicilian speedrun: "the key
// question before ever taking like this — can the queen be trapped?"). The
// student's queen takes a pawn on a flank file; the count is its squares from
// there, read with the student to move again. Pure chess.js.
import { Chess, type Color } from 'chess.js';
import { sideToMoveAs } from './threatOut';

export interface QueenGrab { square: string; exits: number }

export function queenGrab(fenBefore: string, san: string, student: Color): QueenGrab | null {
  if (!/^Qx[abgh][1-8]/.test(san)) return null;
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return null; }
  if (c.turn() !== student) return null;
  let m;
  try { m = c.move(san); } catch { return null; }
  const again = sideToMoveAs(c.fen(), student);
  if (!again) return null;
  const own = new Chess(again);
  return { square: m.to, exits: own.moves({ verbose: true }).filter((x) => x.from === m.to).length };
}

/** A RUN OF TRADES (his "when a lot of exchanges happen it's a very common
 *  time to blunder — people forget to update their picture of the board"):
 *  their capture now, after two or more captures in the last three moves, with
 *  the student to move. `history` ends on the board `san` is played on. */
export function tradeRun(history: readonly string[], san: string, moverIsStudent: boolean): boolean {
  if (moverIsStudent || !san.includes('x')) return false;
  return [...history.slice(-2), san].filter((s) => s.includes('x')).length >= 2;
}
