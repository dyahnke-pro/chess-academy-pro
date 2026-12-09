// THE ROOK IN ITS OWN PASSER'S PATH (danya b3r6, KwbAHRLJ1RY#193/#194/#196:
// "the rook on b2 stands in the way once the pawn reaches b3", "Black needs a
// tactic to get the rook off the b-file so the pawn can run"): a rook stands
// on its own passed pawn's file, in front of it. Said when the move put it
// there, or when the passer's side is the one to move (the decision is theirs).
// Pure: chess.js only.
import { Chess, type Color, type Square } from 'chess.js';

export interface RookBlocksPasser { side: Color; rook: string; pawn: string; newly: boolean }

function passed(b: Chess, sq: string, c: Color): boolean {
  const f = sq.charCodeAt(0) - 97; const r = Number(sq[1]);
  for (let df = -1; df <= 1; df += 1) {
    const ff = f + df; if (ff < 0 || ff > 7) continue;
    for (let rr = 1; rr <= 8; rr += 1) {
      if (c === 'w' ? rr <= r : rr >= r) continue;
      const p = b.get(`${String.fromCharCode(97 + ff)}${rr}` as Square);
      if (p && p.type === 'p' && p.color !== c) return false;
    }
  }
  return true;
}

export function rookBlocksPasser(fenBefore: string, san: string): RookBlocksPasser | null {
  let c: Chess; let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return null; }
  const toMove = c.turn();
  for (const row of c.board()) for (const p of row) {
    if (!p || p.type !== 'p' || !passed(c, p.square, p.color)) continue;
    const r = Number(p.square[1]);
    for (let k = 1; k <= 8; k += 1) {
      const rr = p.color === 'w' ? r + k : r - k;
      if (rr < 1 || rr > 8) break;
      const at = `${p.square[0]}${rr}`;
      const q = c.get(at as Square);
      if (!q) continue;
      if (q.type === 'r' && q.color === p.color) {
        const newly = m.piece === 'r' && m.to === at && m.color === p.color;
        if (newly || toMove === p.color) return { side: p.color, rook: at, pawn: p.square, newly };
      }
      break;
    }
  }
  return null;
}
