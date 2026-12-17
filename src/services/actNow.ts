// ACT AT ONCE (Danya video 6, the ending after …Rxc8: "White's only chance was
// to get active at once", "Nd6 the only move with real saving chances", "after
// Re1 there is no activity left"). Two reads, both seats:
//  · ONLY THE ACTIVE MOVE — on the board before the move, the engine's best
//    (root MultiPV) is a move whose unit then hits two of the other side's
//    units, a piece among them, and every other move is at least half a pawn
//    worse by the same read.
//  · THE BACKING GONE — the move played costs a pawn or more, the engine's
//    best was such an active move, and its own line takes back on the square
//    it went to with a unit the move just played takes away: after the move,
//    nothing of the mover's could take back there, so the active try no longer
//    works (checked on the board with chess.js).
import { Chess, type Square } from 'chess.js';
import type { AnalysisLine } from '../types';

export interface ActiveTry {
  san: string;
  uci: string;
  from: string;
  to: string;
  piece: string;
  /** The units of theirs it hits from its new square (pieces first). */
  hits: Array<{ piece: string; square: string }>;
  /** Mover's-view centipawns the next-best move is worse by. */
  gapCp: number;
}

export interface BackingGone {
  /** The move played and the unit it took off the job. */
  san: string;
  unit: { piece: string; from: string; to: string };
  /** The active try it gave up, and the square where the unit took back. */
  active: ActiveTry;
  /** Their capture on that square in the try's line (SAN as on its board). */
  capture: string;
  costCp: number;
}

const ONLY_GAP_CP = 50;
const COST_CP = 100;
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const cpOf = (l: AnalysisLine, sgn: number): number => (l.mate != null ? Math.sign(l.mate) * (10_000 - Math.abs(l.mate)) : l.evaluation) * sgn;
const mv = (c: Chess, u: string) => { try { return c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; } };

/** The other side's units the piece on `sq` attacks (not the king). */
function unitsHit(c: Chess, sq: string): Array<{ piece: string; square: string }> {
  const p = c.get(sq as Square);
  if (!p) return [];
  const them = p.color === 'w' ? 'b' : 'w';
  const out: Array<{ piece: string; square: string }> = [];
  for (const row of c.board()) for (const x of row) {
    if (!x || x.color !== them || x.type === 'k') continue;
    if (c.attackers(x.square, p.color).includes(sq as Square)) out.push({ piece: x.type, square: x.square });
  }
  return out.sort((a, b) => VALUE[b.piece] - VALUE[a.piece]);
}

/** The engine's best move when it is the one active move (see above). */
export function onlyActiveMove(fen: string, before: readonly AnalysisLine[]): ActiveTry | null {
  if (before.length < 2) return null;
  const sgn = new Chess(fen).turn() === 'w' ? 1 : -1;
  const [b, second] = before;
  if (b.mate != null || !b.moves[0]) return null;
  const gap = cpOf(b, sgn) - cpOf(second, sgn);
  if (gap < ONLY_GAP_CP) return null;
  const c = new Chess(fen);
  const m = mv(c, b.moves[0]);
  if (!m || m.captured || m.piece === 'k' || m.piece === 'p') return null;
  const hits = unitsHit(c, m.to);
  if (hits.length < 2 || !hits.some((h) => h.piece !== 'p')) return null;
  return { san: m.san, uci: b.moves[0], from: m.from, to: m.to, piece: m.piece, hits, gapCp: gap };
}

/** The move that took away the active try's backing (see above). */
export function backingGone(fenBefore: string, san: string, before: readonly AnalysisLine[], after: readonly AnalysisLine[]): BackingGone | null {
  const active = onlyActiveMove(fenBefore, before);
  if (!active || after.length === 0 || after[0].mate != null) return null;
  const c0 = new Chess(fenBefore);
  const mover = c0.turn();
  const sgn = mover === 'w' ? 1 : -1;
  const cost = cpOf(before[0], sgn) - cpOf(after[0], sgn);
  if (cost < COST_CP) return null;
  let played;
  try { played = new Chess(fenBefore).move(san); } catch { return null; }
  if (!played || played.captured || `${played.from}${played.to}` === active.uci.slice(0, 4)) return null;
  // The try's line: they take on its square, a unit of the mover's takes back.
  const line = before[0].moves;
  const t = new Chess(fenBefore);
  if (!mv(t, line[0])) return null;
  const take = line[1] ? mv(t, line[1]) : null;
  if (!take || take.to !== active.to || !take.captured) return null;
  const back = line[2] ? mv(t, line[2]) : null;
  if (!back || back.to !== active.to || back.from !== played.from) return null;
  // After the move: their unit still hits the square, and nothing of the mover's but the try's own piece could take back there.
  const a = new Chess(fenBefore);
  a.move(san);
  const sq = active.to as Square;
  const them = mover === 'w' ? 'b' : 'w';
  if (a.attackers(sq, them).length === 0) return null;
  const guards = a.attackers(sq, mover).filter((s) => s !== (active.from as Square));
  if (guards.length > 0) return null;
  return { san: played.san, unit: { piece: played.piece, from: played.from, to: played.to }, active, capture: take.san, costCp: cost };
}

export const activeSquares = (x: ActiveTry): string[] => [x.to, ...x.hits.map((h) => h.square)];
