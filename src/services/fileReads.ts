// TWO FILE READS on the move (both seats). Pure (chess.js). Data only;
// `teachingSentence` words them.
//
//   rookBlocked — his "Re1 does nothing since the e3 pawn blocks the file": a
//     rook move onto a file where the mover's own pawn stands ahead of it (not
//     a passed pawn, which a rook behind it pushes, and not a pawn that can step
//     forward safely, which the rook backs up), so the file is shut for it.
//   fileOpener  — his "h5 to rip open the h-file": a pawn move on a file where
//     the mover's rook stands behind it with nothing between, the other king
//     within a file of it, and an enemy pawn on a neighbouring file ahead of
//     it within two squares — the lever that opens the file toward the king.
//   fileLocked  — his "…c4 closes the queenside and makes the rook look bad":
//     a pawn move that stops right in front of an enemy pawn with an enemy rook
//     behind it on its file (nothing between), leaving that pawn with no step and
//     no capture — the rook's file is shut, and the other side chose it.
import { Chess, type Color, type Square } from 'chess.js';
import { asIfToMove, legalSeeGainFor } from './positionReadingService';

const sq = (f: number, r: number): Square => `${String.fromCharCode(97 + f)}${r}` as Square;

function passed(c: Chess, at: Square, side: Color): boolean {
  const f = at.charCodeAt(0) - 97; const r = Number(at[1]);
  for (let df = -1; df <= 1; df++) {
    const ff = f + df;
    if (ff < 0 || ff > 7) continue;
    for (let rr = 1; rr <= 8; rr++) {
      const ahead = side === 'w' ? rr > r : rr < r;
      if (!ahead) continue;
      const p = c.get(sq(ff, rr));
      if (p && p.type === 'p' && p.color !== side) return false;
    }
  }
  return true;
}

/** `side`'s pawn on `from` can step one square forward without the other side
 *  winning it there (the legal exchange). */
function pawnCanAdvance(c: Chess, from: Square, side: Color): boolean {
  const ahead = sq(from.charCodeAt(0) - 97, Number(from[1]) + (side === 'w' ? 1 : -1));
  if (c.get(ahead)) return false;
  const f = asIfToMove(c.fen(), side);
  if (!f) return false;
  const b = new Chess(f);
  try { b.move({ from, to: ahead }); } catch { return false; }
  return legalSeeGainFor(b.fen(), ahead, side === 'w' ? 'b' : 'w') <= 0;
}

export interface RookBlocked { mover: Color; rook: Square; pawn: Square }

export function rookBlocked(fenBefore: string, san: string): RookBlocked | null {
  let after: Chess; let mv: ReturnType<Chess['move']>;
  try { after = new Chess(fenBefore); mv = after.move(san); } catch { return null; }
  if (mv.piece !== 'r' || mv.captured || after.inCheck()) return null;
  // A rook that stays on its file (along a rank onto the same file it left) is not new to it.
  if (mv.from[0] === mv.to[0]) return null;
  const side = mv.color;
  const f = mv.to.charCodeAt(0) - 97; const r = Number(mv.to[1]);
  const step = side === 'w' ? 1 : -1;
  for (let rr = r + step; rr >= 1 && rr <= 8; rr += step) {
    const p = after.get(sq(f, rr));
    if (!p) continue;
    if (p.type === 'p' && p.color === side) {
      if (passed(after, sq(f, rr), side)) return null;
      // A pawn that can step forward safely is one the rook backs up (Rb1
      // behind b2 for b4); blocked is a pawn that cannot advance for free.
      return pawnCanAdvance(after, sq(f, rr), side) ? null : { mover: side, rook: mv.to, pawn: sq(f, rr) };
    }
    if (p.color !== side) return null;
  }
  return null;
}

export interface FileOpener { mover: Color; pawn: Square; file: string; rook: Square; target: Square; king: Square }

export function fileOpener(fenBefore: string, san: string): FileOpener | null {
  let after: Chess; let mv: ReturnType<Chess['move']>;
  try { after = new Chess(fenBefore); mv = after.move(san); } catch { return null; }
  if (mv.piece !== 'p' || mv.captured) return null;
  const side = mv.color;
  const them: Color = side === 'w' ? 'b' : 'w';
  const f = mv.to.charCodeAt(0) - 97; const r = Number(mv.to[1]);
  const king = after.board().flat().find((x) => x?.type === 'k' && x.color === them)?.square;
  if (!king || Math.abs(king.charCodeAt(0) - 97 - f) > 1) return null;
  // Own rook behind the pawn on its file, nothing between.
  const back = side === 'w' ? -1 : 1;
  let rook: Square | null = null;
  for (let rr = r + back; rr >= 1 && rr <= 8; rr += back) {
    const p = after.get(sq(f, rr));
    if (!p) continue;
    if (p.type === 'r' && p.color === side) rook = sq(f, rr);
    break;
  }
  if (!rook) return null;
  const fwd = side === 'w' ? 1 : -1;
  for (const df of [-1, 1]) {
    const ff = f + df;
    if (ff < 0 || ff > 7) continue;
    for (const d of [1, 2]) {
      const rr = r + fwd * d;
      if (rr < 1 || rr > 8) continue;
      const p = after.get(sq(ff, rr));
      if (p && p.type === 'p' && p.color === them) return { mover: side, pawn: mv.to, file: mv.to[0], rook, target: sq(ff, rr), king };
    }
  }
  return null;
}

export interface FileLocked { mover: Color; pawn: Square; blocked: Square; rook: Square; file: string }

export function fileLocked(fenBefore: string, san: string): FileLocked | null {
  let before: Chess; let after: Chess; let mv: ReturnType<Chess['move']>;
  try { before = new Chess(fenBefore); after = new Chess(fenBefore); mv = after.move(san); } catch { return null; }
  if (mv.piece !== 'p' || mv.captured || mv.promotion) return null;
  const side = mv.color;
  const them: Color = side === 'w' ? 'b' : 'w';
  const f = mv.to.charCodeAt(0) - 97; const r = Number(mv.to[1]);
  // The enemy pawn the move now stands in front of.
  const br = r + (side === 'w' ? 1 : -1);
  if (br < 1 || br > 8) return null;
  const blocked = sq(f, br);
  const bp = after.get(blocked);
  if (!bp || bp.type !== 'p' || bp.color !== them) return null;
  // Its rook behind it on the file, nothing between.
  const back = them === 'w' ? -1 : 1;
  let rook: Square | null = null;
  for (let rr = br + back; rr >= 1 && rr <= 8; rr += back) {
    const p = after.get(sq(f, rr));
    if (!p) continue;
    if (p.type === 'r' && p.color === them) rook = sq(f, rr);
    break;
  }
  if (!rook) return null;
  // Locked: the pawn has no capture now; before, it still had one, or the
  // square in front of it was free.
  const caps = (c: Chess): boolean => [-1, 1].some((df) => {
    const ff = f + df; const rr = br + (them === 'w' ? 1 : -1);
    if (ff < 0 || ff > 7 || rr < 1 || rr > 8) return false;
    const t = c.get(sq(ff, rr));
    return !!t && t.color === side;
  });
  if (caps(after)) return null;
  const aheadBefore = before.get(sq(f, br + (them === 'w' ? 1 : -1)));
  if (aheadBefore && !caps(before)) return null;
  return { mover: side, pawn: mv.to, blocked, rook, file: String.fromCharCode(97 + f) };
}
