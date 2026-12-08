// keepTheBishop — STEP THE BISHOP WHERE THE KNIGHT CANNOT TAKE IT (Danya build, 2026-12-07).
//
// His "against Nh4, prefer …Be6, keeping the bishop, over …Bg6": a knight move
// hits a bishop, and of the bishop's safe squares some are in reach of that
// knight (it takes and the bishop is traded for it) and some are not. The
// square out of reach keeps the bishop. Existing reads do not cover it:
// `kickMap` reads a kick after a recapture and where the piece lands,
// `tryLines`' bishop-pair claim reads a try that takes a bishop with a knight,
// `moveStops` a kick a move prevents. None compares the retreats by whether
// the kicking knight can take there.
//
// chess.js and the legal exchange only. The move is a knight's non-capture
// that attacks a bishop of the other side, not giving check. The bishop's
// retreats (squares nearer its own back rank) that the legal exchange leaves
// safe are split: in reach of the knight, and not.
import { Chess, type Color, type Square } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';

export interface KeepTheBishop { kicker: Color; knight: Square; bishop: Square; keep: Square[]; traded: Square[] }

const KNIGHT_STEPS: ReadonlyArray<[number, number]> = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];

function knightReaches(from: string, to: string): boolean {
  const df = to.charCodeAt(0) - from.charCodeAt(0);
  const dr = Number(to[1]) - Number(from[1]);
  return KNIGHT_STEPS.some(([a, b]) => a === df && b === dr);
}

export function keepTheBishop(fenBefore: string, san: string): KeepTheBishop | null {
  const c = new Chess();
  try { c.load(fenBefore); } catch { return null; }
  let mv;
  try { mv = c.move(san); } catch { return null; }
  if (mv.piece !== 'n' || mv.captured || c.inCheck()) return null;
  const kicker = mv.color;
  const owner: Color = kicker === 'w' ? 'b' : 'w';
  const after = c.fen();
  const bishops = c.board().flat().filter((p): p is NonNullable<typeof p> => !!p && p.type === 'b' && p.color === owner && knightReaches(mv.to, p.square));
  for (const b of bishops) {
    const keep: Square[] = [];
    const traded: Square[] = [];
    for (const m of c.moves({ square: b.square, verbose: true })) {
      if (m.captured) continue;
      // Retreats only: the choice is where the bishop steps back to.
      const rel = (sq: string): number => (owner === 'w' ? Number(sq[1]) : 9 - Number(sq[1]));
      if (rel(m.to) >= rel(b.square)) continue;
      const a = new Chess(after);
      a.move(m.san);
      if (legalSeeGainFor(a.fen(), m.to, kicker) > 0) continue;
      (knightReaches(mv.to, m.to) ? traded : keep).push(m.to);
    }
    if (keep.length && traded.length) return { kicker, knight: mv.to, bishop: b.square, keep, traded };
  }
  return null;
}
