// frozenTarget — THE PAWN WILL FALL, AND NOTHING CAN COME TO HELP (Danya,
// the-positional-sacrifice: "the a6 pawn will fall, while Black's entire
// queenside is frozen in place").
//
// `findWeakPawns` names a weak pawn; nothing counted whether it can be held.
// The read, chess.js only (G0), both seats:
//   · a weak pawn (isolated, backward or doubled, `findWeakPawns`) that cannot
//     move: the square in front is taken or covered by an enemy pawn, and it
//     has nothing to capture;
//   · no pawn of its side stands on a neighbouring file behind it, so no pawn
//     can ever come to guard it — it is frozen;
//   · counted over two moves, each side handed the move: the attacker's pieces
//     that can stand on a safe square hitting it (already there, or one or two
//     moves away) against the defender's pieces that can stand on a safe square
//     guarding it the same way — and the attacker has strictly more.
// A square is SAFE for a piece when the other side cannot win material taking
// it there (the legal exchange, `legalSeeGainOn`); a king's moves are its
// legal moves. The claim is the count, never the engine's verdict.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { findWeakPawns, legalSeeGainOn } from './positionReadingService';
import { sideToMoveAs } from './threatOut';
import { liteMoves, makeLite, undoLite } from './liteMoves';
import { PIECE_NAMES } from '../types/tacticTypes';
import { andList, countWord } from '../utils/andList';
import { rotateStem, stemKeyOf } from '../utils/rotateStem';
import { openSentence } from '../utils/openSentence';
import { piecesSaid } from './pieceRef';
import { evalBand, evalBandWords } from './evalBand';

/** The engine's read of the board: its best line (UCI) and its score from the
 *  student's seat. With it, a pawn of the student's that falls IN that line
 *  while the score stays clearly in their favour is said as affordable. */
export interface FrozenTargetRead { bestUci: readonly string[]; studentCp: number | null }

/** The capture of the pawn on `pawn` inside the engine's line, as it is said
 *  ("…Rxc4"); null when the line never takes it or the pawn has moved first. */
function fallsInLine(fen: string, pawn: Square, victim: Color, uci: readonly string[]): string | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  for (const u of uci) {
    const on = c.get(pawn);
    if (!on || on.type !== 'p' || on.color !== victim) return null;
    const mover = c.turn();
    let m: Move;
    try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; }
    if (m.to === pawn && mover !== victim && m.captured === 'p') return `${mover === 'b' ? '…' : ''}${m.san}`;
  }
  return null;
}

export interface Reacher { square: Square; type: PieceSymbol; moves: 0 | 1 | 2 }

export interface FrozenTarget {
  /** The side that wins the pawn. */
  side: Color;
  pawn: Square;
  attackers: Reacher[];
  defenders: Reacher[];
  text: string;
  squares: Square[];
  /** The capture in the engine's line the student can afford, when said. */
  affordable: string | null;
}

/** Does the piece now on `at` (on `c`) hit `target`? */
function hits(c: Chess, at: Square, target: Square, color: Color): boolean {
  return c.attackers(target, color).includes(at);
}

/** Can `color`'s piece stand on `at` (on `c`, the other side to move) without
 *  the other side winning material by taking it? */
function safeOn(c: Chess, at: Square): boolean {
  return legalSeeGainOn(c, at) < 1;
}

/** The fewest moves (0–2) `color`'s piece on `from` needs to stand safely
 *  hitting `target`, `color` handed the move; null when more. */
function reach(fen: string, from: Square, target: Square, color: Color): 0 | 1 | 2 | null {
  const own = sideToMoveAs(fen, color);
  if (!own) return null;
  const base = new Chess(own);
  if (hits(base, from, target, color)) return 0;
  let best: 1 | 2 | null = null;
  // Each move played and taken back on one board, without its notation
  // (`liteMoves`): the board after is the board `move()` leaves.
  for (const m1 of liteMoves(base, { square: from })) {
    if (m1.to === target) continue; // taking it is the fall, not a count
    makeLite(base, m1);
    if (hits(base, m1.to, target, color)) {
      const safe = safeOn(base, m1.to);
      undoLite(base);
      if (safe) return 1;
      continue;
    }
    if (best !== null) { undoLite(base); continue; }
    const back = sideToMoveAs(base.fen(), color);
    undoLite(base);
    if (!back) continue;
    const b = new Chess(back);
    for (const m2 of liteMoves(b, { square: m1.to })) {
      if (m2.to === target) continue;
      makeLite(b, m2);
      const found = hits(b, m2.to, target, color) && safeOn(b, m2.to);
      undoLite(b);
      if (found) { best = 2; break; }
    }
  }
  return best;
}

/** Every non-pawn piece of `color` and the moves it needs to reach `target`. */
function reachers(fen: string, target: Square, color: Color): Reacher[] {
  const c = new Chess(fen);
  const out: Reacher[] = [];
  for (const row of c.board()) for (const cell of row) {
    if (!cell || cell.color !== color || cell.type === 'p') continue;
    const n = reach(fen, cell.square, target, color);
    if (n !== null) out.push({ square: cell.square, type: cell.type, moves: n });
  }
  return out.sort((a, b) => a.moves - b.moves || a.square.localeCompare(b.square));
}

/** Is `color`'s pawn on `sq` stuck where it stands, with no pawn behind it on a
 *  neighbouring file to come to its aid? How it is stuck: `blocked` (a man stands in front), `covered` (the step
 *  forward lands where an enemy pawn takes it, and nothing of its own takes
 *  back — `by` that pawn), or null when it is not frozen. */
type Frozen = { how: 'blocked' } | { how: 'covered'; by: Square };
function frozen(c: Chess, sq: Square, color: Color): Frozen | null {
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]);
  const up = color === 'w' ? 1 : -1;
  const enemy: Color = color === 'w' ? 'b' : 'w';
  const ahead = `${sq[0]}${r + up}` as Square;
  if (r + up < 1 || r + up > 8) return null;
  // Blocked, or the step forward walks onto an enemy pawn's square with
  // nothing of its own to take back there.
  const coverer = [-1, 1].map((df) => {
    const ff = f + df;
    const rr = r + 2 * up;
    if (ff < 0 || ff > 7 || rr < 1 || rr > 8) return null;
    const at = `${String.fromCharCode(97 + ff)}${rr}` as Square;
    const p = c.get(at);
    return p && p.type === 'p' && p.color === enemy ? at : null;
  }).find((x): x is Square => !!x) ?? null;
  const how: Frozen | null = c.get(ahead) ? { how: 'blocked' }
    : coverer && c.attackers(ahead, color).length === 0 ? { how: 'covered', by: coverer } : null;
  if (!how) return null;
  // It cannot trade itself off: nothing of theirs on its capture squares.
  for (const df of [-1, 1]) {
    const ff = f + df;
    if (ff < 0 || ff > 7) continue;
    const p = c.get(`${String.fromCharCode(97 + ff)}${r + up}` as Square);
    if (p && p.color === enemy) return null;
  }
  // No pawn of its own on a neighbouring file, level with it or behind it,
  // that could step up to guard it.
  for (const row of c.board()) for (const cell of row) {
    if (!cell || cell.type !== 'p' || cell.color !== color) continue;
    const cf = cell.square.charCodeAt(0) - 97;
    const cr = Number(cell.square[1]);
    if (Math.abs(cf - f) !== 1) continue;
    if (color === 'w' ? cr < r : cr > r) return null;
  }
  return how;
}

/** The weak pawn that falls on the board, either side's, from the student's
 *  seat; null when none. */
export function frozenTarget(fen: string, student: Color, read?: FrozenTargetRead): FrozenTarget | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.isGameOver()) return null;
  // The count hands each side the move in turn; with the side to move in
  // check the other side cannot be handed it, so its pieces would all read as
  // unable to guard (a king beside its own pawn counted as no guard). No count,
  // no claim.
  if (c.isCheck()) return null;
  const toMove = c.turn();
  // The side to move's chance first: it moves first in the count.
  for (const side of [toMove, toMove === 'w' ? 'b' : 'w'] as Color[]) {
    const victim: Color = side === 'w' ? 'b' : 'w';
    const weak = findWeakPawns(fen, victim);
    const pawns = [...new Set([...weak.isolated, ...weak.backward, ...weak.doubled])].sort();
    for (const pawn of pawns) {
      const stuck = frozen(c, pawn, victim);
      if (!stuck) continue;
      const attackers = reachers(fen, pawn, side);
      if (attackers.length === 0) continue;
      const defenders = reachers(fen, pawn, victim);
      if (attackers.length <= defenders.length) continue;
      const mine = side === student;
      const pawnOwn = mine ? 'their' : 'your';
      const pieceOwn = mine ? 'your' : 'their';
      const otherOwn = mine ? 'theirs' : 'yours';
      // Each piece by what it is, the owner said once; the board lights them.
      const typeAt = new Map(attackers.map((a) => [a.square as string, a.type]));
      const named = andList(piecesSaid(fen, attackers.map((a) => a.square), pieceOwn, (sq) => `the ${PIECE_NAMES[typeAt.get(sq) ?? 'p']} on ${sq}`));
      const guard = defenders.length === 0
        ? `none of ${otherOwn} can guard it`
        : `only ${countWord(defenders.length)} of ${otherOwn} can guard it`;
      const key = stemKeyOf(`${fen}|frozen-target`);
      const lead = rotateStem([
        `${openSentence(pawnOwn)} pawn on ${pawn} will fall.`,
        `${openSentence(pawnOwn)} pawn on ${pawn} cannot be held.`,
      ], key);
      const count = `${openSentence(countWord(attackers.length))} of ${pieceOwn} pieces can reach it, ${named}, and ${guard}.`;
      const freeze = stuck.how === 'blocked'
        ? rotateStem([
          'It cannot move, and no pawn can come to its aid.',
          'It is frozen in place, and no pawn can step up to guard it.',
        ], key + 1)
        : rotateStem([
          `It cannot step forward without ${pieceOwn} pawn on ${stuck.by} taking it, and no pawn can come to its aid.`,
          `A step forward only drops it to ${pieceOwn} pawn on ${stuck.by}, and no pawn can step up to guard it.`,
        ], key + 1);
      // The student's own pawn, and the engine's best line lets it go while
      // the score stays clearly theirs: the loss is affordable, said with the
      // capture and the standing after it (the line's own score).
      const cp = read?.studentCp ?? null;
      const band = cp !== null && cp > 0 ? evalBand(cp) : null;
      const taken = !mine && read && (band === 'clearly' || band === 'decisive') ? fallsInLine(fen, pawn, victim, read.bestUci) : null;
      const affordable = taken && band ? taken : null;
      const close = mine
        ? 'Bring them all to bear on it.'
        : affordable && band
          ? `You can afford to let it go: the engine's best line gives it up to ${affordable}, and you are still ${evalBandWords(band, 'better')} after it.`
          : 'Bring a guard to it, or find play elsewhere before it drops.';
      const text = `${lead} ${count} ${freeze} ${close}`;
      const squares: Square[] = [pawn, ...attackers.map((a) => a.square), ...defenders.map((d) => d.square)];
      return { side, pawn, attackers, defenders, text, squares: [...new Set(squares)], affordable };
    }
  }
  return null;
}
