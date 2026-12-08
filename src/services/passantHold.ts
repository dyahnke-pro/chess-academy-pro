// passantHold — THE PAWN THAT HOLDS A HOME PAWN BY EN PASSANT (Danya build, 2026-12-07).
//
// His "later …a4 can meet b4 with en passant": a pawn pushed to its fourth
// rank beside a file whose enemy pawn still stands at home. That pawn's single
// step lands on a square the pushed pawn guards, and its double step lands
// beside it and is taken en passant — the home pawn cannot advance for free.
// Existing reads do not cover it: `pawnJudgement` weighs an en passant capture
// once it is on the board (taking it or keeping the clamp), the lever and
// break reads look at pawns already in contact. None reads the threat of en
// passant as a hold on a pawn still at home.
//
// chess.js only. The move is a pawn's non-capture onto its fourth rank (rank 5
// for White, rank 4 for Black). On a neighbouring file the enemy pawn stands
// on its home rank with the two squares in front of it empty. Wing pawns
// only (a, b, g, h files).
import { Chess, type Color, type Square } from 'chess.js';

export interface PassantHold { mover: Color; pawn: Square; held: Square; step: Square; double: Square; capture: string }

export function passantHold(fenBefore: string, san: string): PassantHold | null {
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return null; }
  let mv;
  try { mv = c.move(san); } catch { return null; }
  if (mv.piece !== 'p' || mv.captured || mv.promotion) return null;
  const me = mv.color;
  const enemy: Color = me === 'w' ? 'b' : 'w';
  const fourth = me === 'w' ? 5 : 4;
  if (Number(mv.to[1]) !== fourth) return null;
  // A wing pawn: a centre push beside a home pawn is a space move, and the
  // en passant hold there is not the point of it.
  if (!'abgh'.includes(mv.to[0])) return null;
  const home = enemy === 'w' ? 2 : 7;
  const stepRank = enemy === 'w' ? 3 : 6;
  const f = mv.to.charCodeAt(0);
  for (const nf of [f - 1, f + 1]) {
    if (nf < 97 || nf > 104) continue;
    const file = String.fromCharCode(nf);
    const held = `${file}${home}` as Square;
    const step = `${file}${stepRank}` as Square;
    const double = `${file}${fourth}` as Square;
    const p = c.get(held);
    if (!p || p.type !== 'p' || p.color !== enemy) continue;
    if (c.get(step) || c.get(double)) continue;
    const capture = `${mv.to[0]}x${step}`;
    return { mover: me, pawn: mv.to, held, step, double, capture };
  }
  return null;
}
