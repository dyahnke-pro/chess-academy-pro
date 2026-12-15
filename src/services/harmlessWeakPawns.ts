// harmlessWeakPawns — "PIECE PLACEMENT TRUMPS PAWN STRUCTURE" (Danya have-check, 2026-11-19).
//
// Danya, Anand–Ivanchuk: "Black's 'weak' pawns are safely defended by the e7
// bishop and do not change the evaluation of the position", and "piece
// placement often trumps pawn structure". The structure reads name every
// doubled, isolated and backward pawn as a weakness; `canBeAimedAt` already
// keeps quiet about one nothing can reach. Nothing said the positive half — the
// damage is real on paper and does not matter on THIS board — so the student
// learns to count a bent structure as a loss when it is not.
//
// The read, chess.js and the engine line the caller holds:
//   - a side's weak pawns (`findWeakPawns`: doubled, isolated, backward);
//   - HARMLESS when no enemy piece attacks it now or can aim at it in one quiet
//     move (`canBeAimedAt`), and a piece of its own side guards it;
//   - said only when a DOUBLED pair (the damage that is seen) is held, and the
//     engine does not have that side worse (≥ -HARMLESS_FLOOR_CP for it): the
//     board itself proves the structure is not costing anything.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { canBeAimedAt, findWeakPawns, ownsMoreSpace } from './positionReadingService';
import { seatCp } from './winChance';
import { materialBalance } from './pieceValues';
import { andList } from '../utils/andList';

/** The side with the bent structure may be at most this much worse for the structure to "not matter". */
export const HARMLESS_FLOOR_CP = 50;

export interface HarmlessWeakPawns {
  side: Color;
  pawns: { square: Square; why: 'doubled' | 'isolated' | 'backward'; guard: Square; guardPiece: PieceSymbol }[];
  text: string;
  squares: Square[];
}

const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

/** The side whose weak pawns are held and cost nothing on the engine's own read, or null. */
export function harmlessWeakPawns(fen: string, student: Color, best: { cp: number | null; mate: number | null } | null): HarmlessWeakPawns | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (!best) return null;
  for (const side of ['w', 'b'] as Color[]) {
    if (seatCp({ evaluation: best.cp ?? 0, mate: best.mate }, side) < -HARMLESS_FLOOR_CP) continue;
    const weak = findWeakPawns(fen, side);
    const tagged = new Map<Square, 'doubled' | 'isolated' | 'backward'>();
    for (const s of weak.doubled) tagged.set(s, 'doubled');
    for (const s of weak.isolated) if (!tagged.has(s)) tagged.set(s, 'isolated');
    for (const s of weak.backward) if (!tagged.has(s)) tagged.set(s, 'backward');
    const held: HarmlessWeakPawns['pawns'] = [];
    for (const [square, why] of tagged) {
      // A lone rim pawn is "isolated" on every board; it is not the bent structure this is about.
      if (why !== 'doubled' && (square[0] === 'a' || square[0] === 'h')) continue;
      if (canBeAimedAt(fen, square, other(side))) continue;
      const guard = c.attackers(square, side).find((a) => { const t = c.get(a)?.type; return !!t && t !== 'p' && t !== 'k'; });
      if (!guard) continue;
      const g = c.get(guard);
      if (!g) continue;
      held.push({ square, why, guard, guardPiece: g.type });
    }
    // The visible damage is a doubled pair: both pawns of it held.
    if (held.filter((h) => h.why === 'doubled').length < 2) continue;
    const mine = side === student;
    const guards = [...new Map(held.map((h) => [h.guard, h])).values()];
    const guardText = andList(guards.map((h) => `the ${NAME[h.guardPiece]} on ${h.guard}`));
    const kinds = [...new Set(held.map((h) => h.why))];
    const text = `${mine ? 'Your' : 'Their'} ${andList(kinds)} pawns on ${andList(held.map((h) => h.square))} look weak, but ${guardText} ${guards.length === 1 ? 'guards' : 'guard'} them and none of ${mine ? 'their' : 'your'} pieces can get at them — the structure costs ${mine ? 'you' : 'them'} nothing here.`;
    return { side, pawns: held, text, squares: [...held.map((h) => h.square), ...guards.map((h) => h.guard)] };
  }
  return null;
}

/** THE CONVERSE (games 11–15, -FRuD #248/#253: "the pawns are bad", "crippled
 *  pawns, no real play on the queenside"): a wing where a side has as many
 *  pawns as the other but a doubled pair among them, so they stand on fewer
 *  files than the other side's — the count says level or more, the files say
 *  fewer, and a passed pawn cannot come from a wing where every file is
 *  matched. A wing that already holds a passed pawn of the side is not this;
 *  pawns the harmless read clears are not either. */
export interface CrippledWing {
  side: Color;
  wing: 'queenside' | 'kingside';
  pawns: Square[];
  doubled: string;
  /** The other side's pawns on the wing. */
  theirs: Square[];
  /** Files the side's pawns stand on. */
  files: number;
}

const WINGS: ReadonlyArray<{ wing: 'queenside' | 'kingside'; files: string }> = [
  { wing: 'queenside', files: 'abc' },
  { wing: 'kingside', files: 'fgh' },
];

export function crippledWing(fen: string, student: Color, best: { cp: number | null; mate: number | null } | null): CrippledWing | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const harmless = harmlessWeakPawns(fen, student, best);
  const pawnsOf = (side: Color, files: string): Square[] => {
    const out: Square[] = [];
    for (const row of c.board()) for (const p of row) if (p && p.type === 'p' && p.color === side && files.includes(p.square[0])) out.push(p.square);
    return out;
  };
  // Ahead of every pawn of the other side on its file and the files beside it.
  const passed = (sq: Square, side: Color): boolean => {
    const f = sq.charCodeAt(0); const r = Number(sq[1]);
    for (const row of c.board()) for (const p of row) {
      if (!p || p.type !== 'p' || p.color === side) continue;
      if (Math.abs(p.square.charCodeAt(0) - f) > 1) continue;
      const pr = Number(p.square[1]);
      if (side === 'w' ? pr > r : pr < r) return false;
    }
    return true;
  };
  for (const side of [student, other(student)]) {
    for (const { wing, files } of WINGS) {
      const mine = pawnsOf(side, files);
      const theirs = pawnsOf(other(side), files);
      if (mine.length < 2 || theirs.length < 1 || mine.length < theirs.length) continue;
      const fileSet = new Set(mine.map((s) => s[0]));
      if (fileSet.size >= theirs.length) continue;
      const doubled = [...fileSet].find((f) => mine.filter((s) => s[0] === f).length >= 2);
      if (!doubled) continue;
      if (mine.some((s) => passed(s, side))) continue;
      if (harmless && harmless.side === side && harmless.pawns.some((p) => p.square[0] === doubled)) continue;
      return { side, wing, pawns: [...mine].sort(), doubled, theirs, files: fileSet.size };
    }
  }
  return null;
}

/** The engine may have the side at most this far from level for "space is no edge here". */
export const SPACE_NO_EDGE_CP = 50;

/** SPACE WITHOUT A PLAN (mirror build 6, -FRuD #254: the side with less room
 *  is comfortable when the side with more has no pawn play to use it). Said
 *  only on the board that proves all three: the side with the crippled wing
 *  owns more space (`ownsMoreSpace`, the one rule), that wing gives it no
 *  pawn play (the crippled-wing read itself), the material is level, and the
 *  engine has the game level. No engine read, no sentence. */
export function spaceWithoutPlay(fen: string, wing: CrippledWing, student: Color, best: { cp: number | null; mate: number | null } | null): string | null {
  if (!best || best.mate !== null || best.cp === null) return null;
  if (Math.abs(best.cp) > SPACE_NO_EDGE_CP) return null;
  // Level material only: with a piece or a pawn up for either side the level
  // score has another cause (an attack, a perpetual), and space is not it.
  if (materialBalance(fen) !== 0) return null;
  if (!ownsMoreSpace(fen, wing.side)) return null;
  const who = wing.side === student ? 'You have' : 'They have';
  return `${who} more space, but it is no edge by itself: with no passed pawn to be made on the ${wing.wing}, the engine has the game level. Space counts only where there is a plan to use it.`;
}
