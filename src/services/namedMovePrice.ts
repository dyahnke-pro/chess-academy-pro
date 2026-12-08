// namedMovePrice — THE ONE PRICE OF A NAMED MOVE (b1, 2026-12-08).
//
// A move he names ("…Bb7", "Qh7 or Qg7 were viable too") is often not among
// the engine's top lines, so no computer could say what it costs. This is the
// one read for it, with two halves and no second copy anywhere:
//   - `namedMovePrice`: SYNC, for a board reader. Looks the move up in the
//     reads the surface already holds (the board's top lines, the weighed
//     candidates, the tries) — each a line whose first move is the move.
//   - `namedMovePriceByEngine`: ASYNC, for the surface that makes the search
//     (Review's record, a lesson, the bench): the move scored in one engine
//     search (`MoveScorer.scoreMoves`, UCI `searchmoves`), and optionally the
//     best move in the SAME search so the two are comparable.
// Both return the move's line and its score from the MOVER's seat; the cost
// against another move is the caller's subtraction of two prices from one
// pool (never two searches at two horizons).
import { Chess } from 'chess.js';
import type { MoveScorer } from './pvPlayback';

export interface PricedLine { evaluation: number; mate: number | null; moves: readonly string[] }

export interface NamedMovePrice {
  san: string;
  uci: string;
  /** Centipawns from the mover's seat (a mate folded to ±10000). */
  moverCp: number;
  mate: number | null;
  /** The line, the named move first (UCI). */
  line: readonly string[];
}

const MATE_CP = 10000;

function moveOf(fen: string, san: string): { san: string; uci: string; mover: 'w' | 'b' } | null {
  try {
    const m = new Chess(fen).move(san);
    return { san: m.san, uci: `${m.from}${m.to}${m.promotion ?? ''}`, mover: m.color };
  } catch { return null; }
}

function priced(mv: { san: string; uci: string; mover: 'w' | 'b' }, l: PricedLine): NamedMovePrice {
  const sign = mv.mover === 'w' ? 1 : -1;
  const white = l.mate != null ? (l.mate > 0 ? MATE_CP : -MATE_CP) : l.evaluation;
  return { san: mv.san, uci: mv.uci, moverCp: white * sign, mate: l.mate, line: l.moves };
}

/** The price of `san` on `fen` from the reads in hand (White-POV lines, each
 *  read of its first move), first pool first. Null: no read holds the move. */
export function namedMovePrice(fen: string, san: string, pools: ReadonlyArray<ReadonlyArray<PricedLine> | null | undefined>): NamedMovePrice | null {
  const mv = moveOf(fen, san);
  if (!mv) return null;
  for (const pool of pools) for (const l of pool ?? []) if (l.moves[0] === mv.uci) return priced(mv, l);
  return null;
}

/** The price of `san` on `fen` from one engine search; with `against`, that
 *  move scored in the SAME search (index 1 of the result). */
export async function namedMovePriceByEngine(fen: string, san: string, scorer: MoveScorer, depth: number, against: string | null = null): Promise<NamedMovePrice[]> {
  const mv = moveOf(fen, san);
  const other = against ? moveOf(fen, against) : null;
  if (!mv) return [];
  const ucis = other && other.uci !== mv.uci ? [mv.uci, other.uci] : [mv.uci];
  const scored = await scorer.scoreMoves(fen, ucis, depth);
  const out: NamedMovePrice[] = [];
  for (const target of other && other.uci !== mv.uci ? [mv, other] : [mv]) {
    const s = scored.find((x) => x.moves[0] === target.uci);
    if (s) out.push(priced(target, s));
  }
  return out;
}
