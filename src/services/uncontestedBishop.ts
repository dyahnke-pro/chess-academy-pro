// THE UNCONTESTED BISHOP (his "White's c4 bishop became a monster, totally
// uncontested"): a bishop whose colour the other side has no bishop on, that
// reaches seven or more squares and aims into the other side's half — no
// piece of theirs can ever trade it off for a like piece. Pure (chess.js).
// Data only; `teachingSentence` words it.
import { Chess, type Color, type Square } from 'chess.js';

export interface UncontestedBishop { side: Color; bishop: Square; colour: 'light' | 'dark'; reach: number; target: Square | null }

const colourOf = (sq: string): 'light' | 'dark' => ((sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 0 ? 'light' : 'dark');

export const UNCONTESTED_REACH = 7;

export function uncontestedBishop(fen: string): UncontestedBishop[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const out: UncontestedBishop[] = [];
  const cells = c.board().flat();
  for (const x of cells) {
    if (!x || x.type !== 'b') continue;
    const them: Color = x.color === 'w' ? 'b' : 'w';
    const colour = colourOf(x.square);
    if (cells.some((y) => y && y.type === 'b' && y.color === them && colourOf(y.square) === colour)) continue;
    // The squares it sweeps, along its four diagonals up to the first piece.
    let reach = 0; let target: Square | null = null;
    const f0 = x.square.charCodeAt(0) - 97; const r0 = Number(x.square[1]);
    for (const [df, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      for (let k = 1; k < 8; k++) {
        const f = f0 + df * k; const r = r0 + dr * k;
        if (f < 0 || f > 7 || r < 1 || r > 8) break;
        const sq = `${String.fromCharCode(97 + f)}${r}` as Square;
        const p = c.get(sq);
        if (p && p.color === x.color) break;
        reach++;
        if (p) { if (!target && p.type !== 'k') target = sq; break; }
      }
    }
    if (reach < UNCONTESTED_REACH) continue;
    out.push({ side: x.color, bishop: x.square, colour, reach, target });
  }
  return out;
}
