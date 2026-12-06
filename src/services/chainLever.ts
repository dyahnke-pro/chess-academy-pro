// chainLever — THEIR PAWN CHAIN, ITS BASE, AND THE PAWNS OF YOURS THAT CAN
// GET AT IT (David 2026-12-06, the first game of WO-DANYA-SHAPE: his
// Nimzowitsch French 6si_sctYAS0, 4:30–7:14). After 5…c4 and 6…b5 he says the
// chain was pushed with no pieces behind it, that both of his pawns can hit it
// at once (b3 on c4, a4 on b5), and later, "which pawn should we take first?
// … the base of the pawn chain". Nimzowitsch's rule (My System, the pawn
// chain): a chain is attacked at its base.
//
// `pawnBreak` names a break once it is PLAYED; this is the same idea one move
// EARLIER, on the board the student moves on: the facts that lead to the
// lever, never the lever itself (David 2026-12-06: "the facts around what you
// should play are enough to lead someone to find the right move").
//
// Read on the board (chess.js), proven by the engine: said only when one of
// the engine's own top moves is a pawn move of the student's that strikes the
// chain (`engineFirstMoves`), so a lever that loses something is never
// pointed at.
//
// PURE: chess.js and the chain-base definition (`chainBase.isChainBase`).
import { Chess, type Color, type Square } from 'chess.js';
import { isChainBase } from './chainBase';
import { squaresProof, type Proof } from './proof';
import { renderChainLever } from './teachingSentence';

export interface ChainLever {
  key: string;
  text: string;
  /** The chain's pawns, base first. */
  chain: string[];
  base: string;
  /** The student's pawns that can strike the chain this move or by a capture. */
  levers: string[];
  squares: string[];
  proof: Proof | null;
}

const sqAt = (f: number, r: number): Square | null => (f < 0 || f > 7 || r < 1 || r > 8 ? null : (`${String.fromCharCode(97 + f)}${r}` as Square));

/** The squares a pawn of `color` on `sq` attacks. */
function pawnHits(sq: string, color: Color): Square[] {
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) + (color === 'w' ? 1 : -1);
  return [sqAt(f - 1, r), sqAt(f + 1, r)].filter((x): x is Square => x !== null);
}

/** The chain held by the base on `sq`: the base, then each pawn ahead that it
 *  holds, diagonally, as far as the chain runs. */
function chainFrom(c: Chess, base: Square, color: Color): Square[] {
  const out: Square[] = [base];
  let frontier: Square[] = [base];
  while (frontier.length) {
    const next: Square[] = [];
    for (const s of frontier) for (const h of pawnHits(s, color)) {
      const p = c.get(h);
      if (p && p.type === 'p' && p.color === color && !out.includes(h)) { out.push(h); next.push(h); }
    }
    frontier = next;
  }
  return out;
}

/** A pawn move of `me` that strikes one of `targets`: it captures one, or lands
 *  where it attacks one. The move's UCI, or null. */
function strikes(c: Chess, uci: string, me: Color, targets: readonly string[]): boolean {
  const m = c.moves({ verbose: true }).find((x) => `${x.from}${x.to}${x.promotion ?? ''}` === uci);
  if (!m || m.piece !== 'p' || m.color !== me) return false;
  if (m.captured && targets.includes(m.to)) return true;
  return pawnHits(m.to, me).some((s) => targets.includes(s));
}

/**
 * Their pawn chain on the student's board, its base, and the student's pawns
 * that can get at it — when one of the engine's own top moves is such a pawn
 * move. `fen`: the student to move. Null otherwise.
 */
export function chainLever(fen: string, student: Color, engineFirstMoves: readonly string[]): ChainLever | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.turn() !== student) return null;
  const them: Color = student === 'w' ? 'b' : 'w';
  for (const row of c.board()) for (const cell of row) {
    if (!cell || cell.type !== 'p' || cell.color !== them) continue;
    const base = cell.square;
    if (!isChainBase(c, base, them)) continue;
    // A chain on the student's side of the board, pushed into their half:
    // the base past the middle for them (rank 5 or lower for Black).
    const rank = Number(base[1]);
    if (them === 'b' ? rank > 5 : rank < 4) continue;
    const chain = chainFrom(c, base, them);
    if (chain.length < 2) continue;
    // The student's pawn moves that strike the chain now (a push onto a
    // square that hits it, or a capture of one of its pawns).
    const levers = new Set<string>();
    for (const m of c.moves({ verbose: true })) {
      if (m.piece !== 'p') continue;
      const hit = (m.captured && chain.includes(m.to)) || pawnHits(m.to, student).some((s) => chain.includes(s));
      if (hit) levers.add(m.from);
    }
    if (levers.size === 0) continue;
    // PROVEN: the engine's own top moves include one of those strikes.
    if (!engineFirstMoves.some((u) => strikes(c, u, student, chain))) continue;
    const leverPawns = [...levers].sort();
    const text = renderChainLever({ chain: [...chain], base, levers: leverPawns.map((s) => s[0]), key: chain.join('') });
    const squares = [...chain, ...leverPawns];
    return { key: `chain-lever:${chain.join('-')}`, text, chain: [...chain], base, levers: leverPawns, squares, proof: squaresProof(text, squares) };
  }
  return null;
}
