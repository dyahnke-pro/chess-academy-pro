// retreatMade — THE PAWN MOVE THAT GIVES A BISHOP A RETREAT (Danya build, 2026-12-07).
//
// His "…h6 gives the f5 bishop a retreat against Nh4": a quiet pawn move that
// empties a square on the diagonal of its own bishop, out in front, so that when
// the other side chases the bishop with a knight or a pawn it can step back
// there. Existing reads do not cover it: `squareReads` calls a minor piece's
// own move a retreat, `pieceCage` reads squares taken from an enemy piece,
// `trappedPiece` a piece with no safe square. None asks what a pawn move gives
// its own bishop.
//
// chess.js and the legal exchange only. The move is a pawn's non-capture. A
// bishop of the mover, off its back rank, can step to the square the pawn left
// after the move and could not before, it is safe there (the other side's
// legal exchange wins nothing), and the other side has a knight or pawn move,
// not a capture, that attacks the bishop where it stands.
import { Chess, type Color, type Square } from 'chess.js';
import { asIfToMove, legalSeeGainFor } from './positionReadingService';

export interface RetreatMade { mover: Color; bishop: Square; retreat: Square; chasers: string[] }

function bishopSteps(fen: string, side: Color, from: Square): Set<string> {
  const f = asIfToMove(fen, side);
  if (!f) return new Set();
  try {
    return new Set(new Chess(f).moves({ square: from, verbose: true }).map((m) => m.to));
  } catch { return new Set(); }
}

export function retreatMade(fenBefore: string, san: string): RetreatMade | null {
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return null; }
  let mv;
  try { mv = c.move(san); } catch { return null; }
  if (mv.piece !== 'p' || mv.captured || mv.promotion || c.inCheck()) return null;
  const me = mv.color;
  const enemy: Color = me === 'w' ? 'b' : 'w';
  const after = c.fen();
  const back = me === 'w' ? '1' : '8';
  const bishops = c.board().flat().filter((p): p is NonNullable<typeof p> => !!p && p.type === 'b' && p.color === me && p.square[1] !== back);
  for (const b of bishops) {
    // A way BACK: the square is nearer the mover's own back rank.
    const back1 = (sq: string): number => (me === 'w' ? Number(sq[1]) : 9 - Number(sq[1]));
    if (back1(mv.from) >= back1(b.square)) continue;
    if (bishopSteps(fenBefore, me, b.square).has(mv.from)) continue;
    if (!bishopSteps(after, me, b.square).has(mv.from)) continue;
    // Safe on the square it would step back to.
    const there = asIfToMove(after, me);
    if (!there) continue;
    const t = new Chess(there);
    try { t.move({ from: b.square, to: mv.from }); } catch { continue; }
    if (legalSeeGainFor(t.fen(), mv.from, enemy) > 0) continue;
    // A knight or pawn move of theirs that hits the bishop where it stands.
    const chasers: string[] = [];
    for (const em of c.moves({ verbose: true })) {
      if ((em.piece !== 'n' && em.piece !== 'p') || em.captured || em.promotion) continue;
      const e = new Chess(after);
      e.move(em.san);
      if (e.attackers(b.square, enemy).includes(em.to)) chasers.push(em.san);
    }
    if (chasers.length === 0) continue;
    return { mover: me, bishop: b.square, retreat: mv.from, chasers };
  }
  return null;
}
