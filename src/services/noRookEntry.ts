// NO WAY IN FOR THE ROOKS (Danya video 6: "Black controls the key squares, so
// the minor pieces win out"): two minor pieces against a rook, and after a
// rook move by the rook side, every square of every open file (no pawn of
// either side on it) in the minor side's half — its first three ranks — is
// held by a unit of the minor side (occupied or attacked). The rooks have no
// entry, which is what lets the minors outweigh the rook; said only where the
// engine has the minor side better by a pawn or more after the move. Board
// (chess.js) and the engine's read after the move. Both seats.
import { Chess, type Square } from 'chess.js';

export interface NoRookEntry {
  /** The side with the minors (for the rook). */
  minors: 'w' | 'b';
  files: string[];
  /** The squares held, per file, in the minor side's half. */
  squares: string[];
  rookSan: string;
}

const BETTER_CP = 100;

export function noRookEntry(fenBefore: string, san: string, afterCp: number | null): NoRookEntry | null {
  const c = new Chess(fenBefore);
  let m;
  try { m = c.move(san); } catch { return null; }
  if (!m || m.piece !== 'r') return null;
  const rookSide = m.color;
  const minors = rookSide === 'w' ? 'b' : 'w';
  const count = (color: 'w' | 'b', t: string) => c.board().flat().filter((x) => x && x.color === color && x.type === t).length;
  const minorCount = (color: 'w' | 'b') => count(color, 'n') + count(color, 'b');
  if (count(rookSide, 'r') - count(minors, 'r') !== 1 || minorCount(minors) - minorCount(rookSide) !== 2) return null;
  if (count('w', 'q') + count('b', 'q') > 0) return null;
  if (afterCp === null) return null;
  if ((minors === 'w' ? afterCp : -afterCp) < BETTER_CP) return null;
  const files: string[] = []; const squares: string[] = [];
  const ranks = minors === 'w' ? [1, 2, 3] : [8, 7, 6];
  for (const f of 'abcdefgh') {
    const pawnOn = [1, 2, 3, 4, 5, 6, 7, 8].some((r) => c.get(`${f}${r}` as Square)?.type === 'p');
    if (pawnOn) continue;
    for (const r of ranks) {
      const sq = `${f}${r}` as Square;
      const u = c.get(sq);
      const held = (u && u.color === minors) || c.attackers(sq, minors).length > 0;
      if (!held) return null;
      squares.push(sq);
    }
    files.push(f);
  }
  if (files.length === 0) return null;
  return { minors, files, squares, rookSan: m.san };
}

export const noRookEntrySquares = (x: NoRookEntry): string[] => x.squares;
