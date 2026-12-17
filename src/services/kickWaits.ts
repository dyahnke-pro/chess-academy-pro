// THE KICK THAT CAN WAIT (Danya video 6: "…a6 held back one more move for
// …Qc7", "…Be7 partly puts off …a6"): the mover's next move is a pawn kick at
// one of the other side's pieces, the engine rates playing the kick first
// about the same as the move, and after the other side's best reply the piece
// is still on its square with the kick still legal — so the move goes first
// and the kick loses nothing by waiting. Reads: the engine's read after the
// move and its read of the board with the kick played first (`followFirst`,
// `followFirstAlts`). Both seats.
import { Chess, type Square } from 'chess.js';
import type { IntentReads } from './moveIntent';

export interface KickWaits {
  /** The kick, SAN on the board before the move ("a6"). */
  kickSan: string;
  pawnTo: string;
  /** The piece it hits, still there after the reply. */
  target: { piece: string; square: string };
  /** Mover's-view centipawns: the kick first minus the move (small either way). */
  gapCp: number;
}

/** Within this, the two orders are "about the same" (mover's view). */
export const KICK_WAIT_CP = 30;

const uciMove = (c: Chess, u: string) => { try { return c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; } };

/** The squares a pawn of `color` on `sq` attacks. */
function pawnHits(sq: string, color: 'w' | 'b'): string[] {
  const f = sq.charCodeAt(0); const r = Number(sq[1]) + (color === 'w' ? 1 : -1);
  if (r < 1 || r > 8) return [];
  return [f - 1, f + 1].filter((x) => x >= 97 && x <= 104).map((x) => `${String.fromCharCode(x)}${r}`);
}

export function kickWaits(fenBefore: string, san: string, reads: IntentReads | null): KickWaits | null {
  if (!reads || reads.after.length === 0) return null;
  const base = new Chess(fenBefore);
  const mover = base.turn();
  const sgn = mover === 'w' ? 1 : -1;
  let played;
  try { played = new Chess(fenBefore).move(san); } catch { return null; }
  if (!played || played.captured || played.piece === 'p') return null;
  const after = reads.after[0];
  if (after.mate != null) return null;
  // The engine's follow-ups further down its lines (`followFirstMore`) count too; each is read only where it is legal before the move (the swapped read).
  const cands = [...(reads.followFirst ? [reads.followFirst] : []), ...(reads.followFirstAlts ?? []), ...(reads.followFirstMore ?? [])];
  for (const ff of cands) {
    if (ff.line.mate != null) continue;
    const c = new Chess(fenBefore);
    const k = uciMove(c, ff.uci);
    if (!k || k.piece !== 'p' || k.captured || k.color !== mover) continue;
    // The kick hits a piece (not a pawn, not the king) of theirs.
    const hit = pawnHits(k.to, mover).map((s) => ({ s, p: c.get(s as Square) })).find((x) => x.p && x.p.color !== mover && x.p.type !== 'p' && x.p.type !== 'k');
    if (!hit || !hit.p) continue;
    if (played.from === hit.s || played.to === hit.s) continue;
    const gap = (ff.line.evaluation - after.evaluation) * sgn;
    if (Math.abs(gap) > KICK_WAIT_CP) continue;
    // After the move and their best reply: the piece still there, the kick still legal and still hitting it.
    const d = new Chess(fenBefore); d.move(san);
    const reply = after.moves[0];
    if (!reply || !uciMove(d, reply)) continue;
    const still = d.get(hit.s as Square);
    if (!still || still.type !== hit.p.type || still.color !== hit.p.color) continue;
    const again = uciMove(d, ff.uci);
    if (!again || again.captured) continue;
    if (!pawnHits(again.to, mover).includes(hit.s)) continue;
    return { kickSan: k.san, pawnTo: k.to, target: { piece: hit.p.type, square: hit.s }, gapCp: gap };
  }
  return null;
}

export const kickWaitsSquares = (x: KickWaits): string[] => [x.pawnTo, x.target.square];
