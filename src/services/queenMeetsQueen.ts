// queenMeetsQueen — MEET THEIR QUEEN WITH YOURS (Danya build, 2026-12-07).
//
// His "after …Bf5, Qb3 is harmless: answer …Qb6": their queen comes out and
// hits a unit of yours that it would win, and your queen can step to a square
// that guards that unit and faces their queen, guarded itself — the raid is
// answered by offering the queen trade. Existing reads do not cover it:
// `threatAnswer` words what the engine's best move does about a threat (take,
// step out, kick, block, guard) and only when it is the engine's choice;
// `practicalReads` judges a queen trade the student made by the material
// lead. None finds the queen move that guards and offers the trade at once.
//
// chess.js and the legal exchange only. The move is a queen move (not a
// capture) after which the queen's capture of some unit of the other side
// wins material. The other side then has a queen move to a square that its
// own units guard, that attacks the raiding queen, after which the raided unit
// no longer falls and the raiding queen's capture on the new square wins
// nothing.
import { Chess, type Color, type Square } from 'chess.js';
import { asIfToMove, legalSeeGainFor } from './positionReadingService';

export interface QueenMeetsQueen { raider: Color; queen: Square; target: Square; answer: string; to: Square }

export function queenMeetsQueen(fenBefore: string, san: string): QueenMeetsQueen | null {
  let c: Chess;
  try { c = new Chess(fenBefore); } catch { return null; }
  let mv;
  try { mv = c.move(san); } catch { return null; }
  if (mv.piece !== 'q' || mv.captured || c.inCheck()) return null;
  const raider = mv.color;
  const def: Color = raider === 'w' ? 'b' : 'w';
  const after = c.fen();
  // The units of theirs the queen now hits and would win.
  const targets: Square[] = [];
  const raidFen = asIfToMove(after, raider);
  if (!raidFen) return null;
  const raid = new Chess(raidFen);
  for (const m of raid.moves({ square: mv.to, verbose: true })) {
    if (!m.captured || m.captured === 'k' || m.captured === 'q') continue;
    if (legalSeeGainFor(after, m.to, raider) > 0) targets.push(m.to);
  }
  if (targets.length !== 1) return null;
  const target = targets[0];
  const myQueen = c.board().flat().find((p) => p?.type === 'q' && p.color === def)?.square;
  if (!myQueen) return null;
  for (const m of c.moves({ square: myQueen, verbose: true })) {
    if (m.captured) continue;
    const a = new Chess(after);
    a.move(m.san);
    if (!a.attackers(mv.to, def).includes(m.to)) continue;
    if (!a.attackers(target, def).includes(m.to)) continue;
    if (a.attackers(m.to, def).length === 0) continue;
    if (legalSeeGainFor(a.fen(), m.to, raider) > 0) continue;
    if (legalSeeGainFor(a.fen(), target, raider) > 0) continue;
    return { raider, queen: mv.to, target, answer: m.san, to: m.to };
  }
  return null;
}
