// THE QUEEN'S FIRST STEP (mirror PmStO-m1Eu4 #44, "…Qc7"): what a queen's
// first move off its home square does, read off the board. The app never calls
// a queen move development (`moveFundamentals` keeps development to the minor
// pieces on purpose); this computer says what the step itself does instead:
// the queen leaves the back rank for a square no enemy piece hits, the home
// square it clears for a rook of its own, and the file it leaves where an
// enemy rook stands. Pure (chess.js); said only when every part is true.
import { Chess, type Color, type Square } from 'chess.js';

export interface QueenFirstStep {
  side: Color;
  from: string;
  to: string;
  /** The rook of its own that can now reach the cleared home square along the rank. */
  rook: string | null;
  /** An enemy rook standing on the file the queen leaves (through any pieces). */
  fileRook: string | null;
}

const FILES = 'abcdefgh';

export function queenFirstStep(fenBefore: string, san: string): QueenFirstStep | null {
  let c: Chess;
  let m: ReturnType<Chess['move']>;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return null; }
  if (m.piece !== 'q' || m.captured || m.san.includes('+') || m.san.includes('#')) return null;
  const home = m.color === 'w' ? 'd1' : 'd8';
  const back = m.color === 'w' ? '1' : '8';
  if (m.from !== home || m.to[1] === back) return null;
  const them: Color = m.color === 'w' ? 'b' : 'w';
  // a safe square: no enemy unit hits it after the move
  if (c.isAttacked(m.to as Square, them)) return null;
  // the rook that can now reach the home square along the back rank
  let rook: string | null = null;
  for (const dir of [-1, 1]) {
    for (let f = FILES.indexOf(home[0]) + dir; f >= 0 && f < 8; f += dir) {
      const sq = `${FILES[f]}${back}` as Square;
      const p = c.get(sq);
      if (!p) continue;
      if (p.type === 'r' && p.color === m.color) rook = rook ?? sq;
      break;
    }
  }
  // an enemy rook on the file the queen leaves
  let fileRook: string | null = null;
  for (let r = 1; r <= 8; r += 1) {
    const sq = `${home[0]}${r}` as Square;
    const p = c.get(sq);
    if (p && p.type === 'r' && p.color === them) { fileRook = sq; break; }
  }
  if (!rook && !fileRook) return null;
  return { side: m.color, from: m.from, to: m.to, rook, fileRook };
}
