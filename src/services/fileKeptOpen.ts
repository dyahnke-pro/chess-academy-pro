// THE FILE KEPT OPEN FOR THE ROOK (Danya video 6: "keep the h-file open"): the
// move played sends a piece elsewhere where the same piece had a move, rated
// about the same by the engine, onto a file that the mover's rook can reach
// in one move and use against a pawn of theirs on that file — and that other
// square stands between the rook's square and the pawn. So the move keeps the
// rook's road open. Reads: the weighing fan (one engine read per candidate):
// the rook's move onto the file must itself be near the engine's best, so the
// road is a real plan, not a wish. Both seats.
import { Chess, type Square } from 'chess.js';
import type { WeighRead } from './weighedMoves';

export interface FileKeptOpen {
  san: string;
  /** The same piece's other move, onto the file, and the file. */
  blocker: { san: string; square: string; piece: string };
  file: string;
  /** The rook's move onto the file and the pawn it would hit there. */
  rook: { san: string; from: string; to: string };
  pawn: string;
}

const SAME_CP = 30;
const ROOK_NEAR_BEST_CP = 50;
const score = (r: WeighRead, sgn: number): number => (r.mate != null ? Math.sign(r.mate) * (10_000 - Math.abs(r.mate)) : r.evaluation) * sgn;

export function fileKeptOpen(fen: string, san: string, reads: readonly WeighRead[] | null): FileKeptOpen | null {
  if (!reads || reads.length < 3) return null;
  const c = new Chess(fen);
  const mover = c.turn();
  const sgn = mover === 'w' ? 1 : -1;
  let played;
  try { played = new Chess(fen).move(san); } catch { return null; }
  if (!played || played.captured || !['n', 'b'].includes(played.piece)) return null;
  const read = (u: string) => reads.find((r) => r.moves[0] === u) ?? null;
  const p = read(`${played.from}${played.to}`);
  if (!p || p.mate != null) return null;
  const best = Math.max(...reads.map((r) => score(r, sgn)));
  for (const alt of c.moves({ square: played.from as Square, verbose: true })) {
    if (alt.to === played.to || alt.captured || alt.to[0] === played.to[0]) continue;
    const ar = read(`${alt.from}${alt.to}`);
    if (!ar || ar.mate != null || Math.abs(score(ar, sgn) - score(p, sgn)) > SAME_CP) continue;
    const file = alt.to[0];
    // A pawn of theirs on the file, none of the mover's between it and the mover's back rank side.
    const dir = mover === 'w' ? -1 : 1; // from the pawn toward the mover's home
    for (const rk of c.moves({ verbose: true })) {
      if (rk.piece !== 'r' || rk.captured || rk.to[0] !== file) continue;
      const rr = read(`${rk.from}${rk.to}`);
      if (!rr || rr.mate != null || best - score(rr, sgn) > ROOK_NEAR_BEST_CP) continue;
      // Walk from the rook's square along the file away from its home to the first unit.
      const start = Number(rk.to[1]);
      const step = -dir; // toward the other side
      let pawn: string | null = null; let crosses = false;
      for (let r = start + step; r >= 1 && r <= 8; r += step) {
        const sq = `${file}${r}`;
        if (sq === alt.to) crosses = true;
        const u = c.get(sq as Square);
        if (u) { if (u.type === 'p' && u.color !== mover) pawn = sq; break; }
      }
      if (!pawn || !crosses) continue;
      return { san: played.san, blocker: { san: alt.san, square: alt.to, piece: alt.piece }, file, rook: { san: rk.san, from: rk.from, to: rk.to }, pawn };
    }
  }
  return null;
}

export const fileKeptOpenSquares = (x: FileKeptOpen): string[] => [x.blocker.square, x.rook.to, x.pawn];
