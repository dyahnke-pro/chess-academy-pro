// THE BREAK THAT WAITS FOR CASTLING (his "White will not push e4 soon with
// the king still central"): the side to move has a central pawn break — a d-
// or e-pawn push that meets an enemy pawn diagonally — while its own king is
// still on its home square with castling rights. Opening the centre first
// opens it on its own king; the break waits until the king is away. Pure
// (chess.js). Data only; `teachingSentence` words it.
import { Chess, type Color } from 'chess.js';

export interface BreakWaits { side: Color; breaks: string[]; king: string }

export function breakWaits(fen: string): BreakWaits | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck() || c.isGameOver()) return null;
  // Past the first moves: a real choice, not the opening's first push.
  if (Number(fen.split(' ')[5] ?? '0') < 5) return null;
  const side = c.turn();
  const home = side === 'w' ? 'e1' : 'e8';
  const k = c.get(home);
  if (!k || k.type !== 'k' || k.color !== side) return null;
  const rights = fen.split(' ')[2] ?? '-';
  if (!(side === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights))) return null;
  const them: Color = side === 'w' ? 'b' : 'w';
  const fwd = side === 'w' ? 1 : -1;
  const breaks: string[] = [];
  for (const m of c.moves({ verbose: true })) {
    if (m.piece !== 'p' || m.captured || (m.from[0] !== 'd' && m.from[0] !== 'e')) continue;
    const f = m.to.charCodeAt(0) - 97; const r = Number(m.to[1]) + fwd;
    if (r < 1 || r > 8) continue;
    const hits = [-1, 1].some((df) => {
      const ff = f + df;
      if (ff < 0 || ff > 7) return false;
      const p = c.get(`${String.fromCharCode(97 + ff)}${r}` as Parameters<Chess['get']>[0]);
      return !!p && p.type === 'p' && p.color === them;
    });
    if (hits) breaks.push(m.san);
  }
  if (breaks.length === 0) return null;
  return { side, breaks, king: home };
}
