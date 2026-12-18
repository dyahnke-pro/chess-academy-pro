// PRINCIPLES THAT FIRE WHEN THE BOARD SHOWS THEIR CONDITION (the lead's
// order: a principle is said only on a board that has it). Pure (chess.js).
// Data only; `teachingSentence` words them.
//
//   kingQueenLine — his "king and queen on one line is always a tactical
//     danger": a side's king and queen on one file, rank or diagonal with at
//     most one piece between them, and the other side has a slider that moves
//     along that kind of line (a rook or queen for a file or rank, a bishop or
//     queen for a diagonal).
//   developWhenAhead — his "even a piece up, finish developing before
//     anything else": a side at least a piece up on material with two or more
//     knights and bishops still on their starting squares.
import { Chess, type Color, type Square } from 'chess.js';
import { sideMaterial } from './pieceValues';
import { isOnHomeSquare } from './development';
import { findPins } from './pinGeometry';
import { asIfToMove, legalSeeGainFor } from './positionReadingService';
import { forcedMateFor } from './kingWalk';
import { lineScore, type EngineLine } from './engineLineRead';
import { MATE_CP } from './mateScale';
import { withMover } from '../utils/sideToMove';

export interface KingQueenLine { side: Color; king: Square; queen: Square; line: 'file' | 'rank' | 'diagonal'; between: Square[] }

const sq = (f: number, r: number): Square => `${String.fromCharCode(97 + f)}${r}` as Square;

export function kingQueenLine(fen: string): KingQueenLine[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const out: KingQueenLine[] = [];
  const cells = c.board().flat();
  for (const side of ['w', 'b'] as const) {
    const k = cells.find((x) => x?.type === 'k' && x.color === side);
    const q = cells.find((x) => x?.type === 'q' && x.color === side);
    if (!k || !q) continue;
    const kf = k.square.charCodeAt(0) - 97; const kr = Number(k.square[1]);
    const qf = q.square.charCodeAt(0) - 97; const qr = Number(q.square[1]);
    const df = Math.sign(qf - kf); const dr = Math.sign(qr - kr);
    const line = kf === qf ? 'file' : kr === qr ? 'rank' : Math.abs(qf - kf) === Math.abs(qr - kr) ? 'diagonal' : null;
    if (!line) continue;
    const between: Square[] = [];
    for (let f = kf + df, r = kr + dr; f !== qf || r !== qr; f += df, r += dr) if (c.get(sq(f, r))) between.push(sq(f, r));
    if (between.length > 1 || Math.max(Math.abs(qf - kf), Math.abs(qr - kr)) < 2) continue;
    const them: Color = side === 'w' ? 'b' : 'w';
    const sliders = line === 'diagonal' ? ['b', 'q'] : ['r', 'q'];
    // A slider of theirs can step onto the line beyond either end next move,
    // with nothing between it and that end: the pin or skewer is one move away.
    const ends: Array<[number, number, number, number]> = [[kf, kr, -df, -dr], [qf, qr, df, dr]];
    const asThemFen = withMover(fen, them) ?? '';
    let t: Chess;
    try { t = new Chess(asThemFen); } catch { continue; }
    const landing = new Set<string>();
    for (const [f0, r0, ef, er] of ends) {
      for (let f = f0 + ef, r = r0 + er; f >= 0 && f < 8 && r >= 1 && r <= 8; f += ef, r += er) {
        const p = c.get(sq(f, r));
        if (p && p.color === side) break;
        landing.add(sq(f, r));
        if (p) break;
      }
    }
    // The geometry only nominates the move; the one pin computer says whether
    // it is a real pin (`pinGeometry.findPins`, `isRealPin`) — a queen that can
    // simply take the pinner is not pinned.
    const pinned = t.moves({ verbose: true }).some((m) => {
      if (!sliders.includes(m.piece) || !landing.has(m.to)) return false;
      const after = new Chess(t.fen());
      after.move(m.san);
      return findPins(after, m.to).length > 0;
    });
    if (!pinned) continue;
    out.push({ side, king: k.square, queen: q.square, line, between });
  }
  return out;
}

export interface DevelopWhenAhead { side: Color; lead: number; home: Square[] }

export function developWhenAhead(
  fen: string,
  /** REQUIRED: the engine's top lines on `fen` (White's view), or null where
   *  the surface has none. A mate the engine finds for the side ahead holds
   *  the advice (mirror 6si #8: "finish developing" beside a mate in 3). */
  lines: readonly EngineLine[] | null,
): DevelopWhenAhead[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const out: DevelopWhenAhead[] = [];
  for (const side of ['w', 'b'] as const) {
    const them: Color = side === 'w' ? 'b' : 'w';
    const lead = sideMaterial(fen, side) - sideMaterial(fen, them);
    if (lead < 3) continue;
    const home = c.board().flat().filter((x) => x && x.color === side && (x.type === 'n' || x.type === 'b') && isOnHomeSquare(x.type, side, x.square)).map((x) => x?.square as Square);
    if (home.length < 2) continue;
    // The win is on the board now: developing is not the job "before anything
    // else" when the side ahead mates by force (a mate by checks on the board,
    // or the engine's own mate for it).
    if (lines?.[0] && lineScore(lines[0], side) >= MATE_CP) continue;
    if (forcedMateFor(fen, side, 3)) continue;
    out.push({ side, lead, home });
  }
  return out;
}

/** THE MINOR GUARDED ONLY BY THE QUEEN (his "a queen guarding a minor piece
 *  invites tactics"): a knight or bishop attacked by the other side whose one
 *  defender is its own queen, and the other side has a safe move (not a
 *  capture) that hits the queen and leaves it no safe square still guarding
 *  the minor. */
function queenChased(fen: string, queen: Square, minor: Square, them: Color): boolean {
  const f = asIfToMove(fen, them);
  if (!f) return false;
  const c = new Chess(f);
  for (const m of c.moves({ verbose: true })) {
    if (m.captured || m.to === minor) continue;
    const a = new Chess(f);
    a.move(m.san);
    if (!a.attackers(queen, them).includes(m.to)) continue;
    const own: Color = them === 'w' ? 'b' : 'w';
    if (legalSeeGainFor(a.fen(), m.to, own) > 0) continue;
    // And the queen has no safe square that still guards the minor.
    const keeps = a.moves({ square: queen, verbose: true }).some((qm) => {
      const b = new Chess(a.fen());
      b.move(qm.san);
      return b.attackers(minor, own).includes(qm.to) && legalSeeGainFor(b.fen(), qm.to, them) <= 0;
    });
    if (keeps) continue;
    return true;
  }
  return false;
}
export interface QueenGuardsMinor { side: Color; minor: Square; queen: Square; attackers: Square[] }

export function queenGuardsMinor(fen: string): QueenGuardsMinor[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const out: QueenGuardsMinor[] = [];
  for (const x of c.board().flat()) {
    if (!x || (x.type !== 'n' && x.type !== 'b')) continue;
    const them: Color = x.color === 'w' ? 'b' : 'w';
    const attackers = c.attackers(x.square, them);
    if (attackers.length === 0) continue;
    const defenders = c.attackers(x.square, x.color);
    if (defenders.length !== 1 || c.get(defenders[0])?.type !== 'q') continue;
    // The tactic it invites: a safe move of theirs that hits the queen, after
    // which the minor falls (the queen cannot guard it and step away).
    if (!queenChased(fen, defenders[0], x.square, them)) continue;
    out.push({ side: x.color, minor: x.square, queen: defenders[0], attackers });
  }
  return out;
}

/** TWO BISHOPS AGAINST TWO KNIGHTS ON AN OPEN BOARD (his "on an open board two
 *  knights usually suffer against two bishops"): one side has both bishops and
 *  no knight, the other both knights and no bishop, and the centre is open —
 *  at most two pawns on the d- and e-files. */
export interface BishopsVsKnights { bishops: Color; centrePawns: number }

export function bishopsVsKnights(fen: string): BishopsVsKnights | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const cells = c.board().flat();
  const count = (side: Color, t: string): number => cells.filter((x) => x && x.color === side && x.type === t).length;
  const centrePawns = cells.filter((x) => x && x.type === 'p' && (x.square[0] === 'd' || x.square[0] === 'e')).length;
  if (centrePawns > 2) return null;
  for (const side of ['w', 'b'] as const) {
    const them: Color = side === 'w' ? 'b' : 'w';
    if (count(side, 'b') === 2 && count(side, 'n') === 0 && count(them, 'n') === 2 && count(them, 'b') === 0) return { bishops: side, centrePawns };
  }
  return null;
}

/** ROOK AGAINST TWO MINORS (his "point counts, six against five, miss that two
 *  pieces beat a rook in the middlegame" and "with nothing else left, a rook
 *  often beats two minors: it vacuums pawns"): one side has a rook more, the
 *  other two knights or bishops more. Middlegame while queens or two or more
 *  other pieces each remain; ending otherwise. */
export interface RookVsMinors { rookSide: Color; phase: 'middlegame' | 'ending' }

export function rookVsMinors(fen: string): RookVsMinors | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const cells = c.board().flat();
  const count = (side: Color, t: string): number => cells.filter((x) => x && x.color === side && x.type === t).length;
  const minors = (side: Color): number => count(side, 'n') + count(side, 'b');
  for (const side of ['w', 'b'] as const) {
    const them: Color = side === 'w' ? 'b' : 'w';
    if (count(side, 'r') - count(them, 'r') !== 1 || minors(them) - minors(side) !== 2) continue;
    if (count(side, 'q') !== count(them, 'q')) continue;
    const others = cells.filter((x) => x && x.type !== 'k' && x.type !== 'p').length;
    const phase = count(side, 'q') > 0 || others >= 7 ? 'middlegame' : 'ending';
    return { rookSide: side, phase };
  }
  return null;
}
