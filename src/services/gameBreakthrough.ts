// gameBreakthrough — THE MOVE THE GAME TURNED ON, read across the moves
// actually played (Danya gold plan, 475QvJRimkI: "the breakthrough came on the
// f-file and kingside, then the king fell"; 26ZXZEiudhA: "Re4 wins the e6
// pawn and then Black's position collapses"). Pure: chess.js and the material
// count. The sentence is `teachingSentence.renderBreakthrough`.
//
// The winner: the side that mates, or ends three points or more ahead. The
// breakthrough: the winner's first capture from the move that led to the last
// board on which the winner was not ahead (a sacrifice counts: the lead dips
// and then never comes back), after which its lead grows by two points or
// more, or the game ends in mate (a mate while behind: the last six moves). Said with the
// file it was played on, the wing, and what followed: checks at the king to
// a mate, a hunt (three or more checks), or the material won.
import { Chess, type Square } from 'chess.js';
import { materialBalance } from './pieceValues';

export interface Breakthrough {
  /** Index into the game's moves (0-based) of the breakthrough move. */
  index: number;
  /** The move it is said on: where the breakthrough is complete (a sacrifice
   *  is said once the material is back), the board he speaks on. */
  saidAt: number;
  side: 'w' | 'b';
  san: string;
  file: string;
  wing: 'queenside' | 'centre' | 'kingside';
  /** What followed: mate, a king hunt (checks), or material won (points). */
  then: { kind: 'mate' } | { kind: 'hunt'; checks: number } | { kind: 'material'; points: number };
  squares: Square[];
}

export function gameBreakthrough(sans: readonly string[]): Breakthrough | null {
  const b = new Chess();
  const fens: string[] = [b.fen()];
  const moves: Array<{ san: string; to: Square; color: 'w' | 'b'; captured: boolean; check: boolean }> = [];
  for (const s of sans) {
    let m;
    try { m = b.move(s); } catch { break; }
    fens.push(b.fen());
    moves.push({ san: m.san, to: m.to, color: m.color, captured: !!m.captured, check: b.inCheck() });
  }
  if (moves.length < 10) return null;
  const mated = b.isCheckmate();
  const last = materialBalance(fens[fens.length - 1]);
  const winner: 'w' | 'b' | null = mated ? moves[moves.length - 1].color : last >= 3 ? 'w' : last <= -3 ? 'b' : null;
  if (!winner) return null;
  const sign = winner === 'w' ? 1 : -1;
  const lead = (k: number): number => materialBalance(fens[k]) * sign;
  const finalLead = lead(fens.length - 1);
  const said = (i: number, at = i): Breakthrough => {
    const m = moves[i];
    const before = lead(i);
    const checks = moves.slice(i).filter((x) => x.color === winner && x.check).length;
    const f = m.to[0];
    const wing = 'abc'.includes(f) ? 'queenside' : 'fgh'.includes(f) ? 'kingside' : 'centre';
    const then: Breakthrough['then'] = mated ? { kind: 'mate' } : checks >= 3 ? { kind: 'hunt', checks } : { kind: 'material', points: finalLead - before };
    return { index: i, saidAt: at, side: winner, san: m.san, file: f, wing, then, squares: [m.to] };
  };
  // THE SACRIFICE THAT BROKE THROUGH: a rook or queen of the winner takes, is
  // taken back (the lead dips two points or more), the winner checks within
  // its next two moves, and the lead never falls below the dip again.
  for (let i = 0; i + 2 < moves.length; i += 1) {
    const m = moves[i];
    if (m.color !== winner || !m.captured || !/^[RQ]/.test(m.san) || !moves[i + 1].captured) continue;
    const dip = lead(i + 2);
    if (lead(i) - dip < 2) continue;
    if (!moves.slice(i + 2, i + 6).some((x) => x.color === winner && x.check)) continue;
    let holds = true;
    for (let k = i + 3; k < fens.length; k += 1) if (lead(k) < dip) { holds = false; break; }
    if (!holds) continue;
    // Said where the material is back (within a point of before the sacrifice).
    let at = i;
    for (let k = i + 2; k < moves.length; k += 1) if (moves[k].color === winner && lead(k + 1) >= lead(i) - 1) { at = k; break; }
    return said(i, at);
  }
  // The last board on which the winner was not ahead: the game turned after it.
  let K = 0;
  for (let k = 0; k < fens.length; k += 1) if (lead(k) <= 0) K = k;
  const start = Math.max(0, K >= fens.length - 2 ? moves.length - 12 : K - 2);
  for (let i = start; i < moves.length; i += 1) {
    const m = moves[i];
    if (m.color !== winner || !m.captured) continue;
    const before = lead(i);
    if (!mated && finalLead - before < 2) continue;
    const checks = moves.slice(i).filter((x) => x.color === winner && x.check).length;
    const f = m.to[0];
    const wing = 'abc'.includes(f) ? 'queenside' : 'fgh'.includes(f) ? 'kingside' : 'centre';
    const then: Breakthrough['then'] = mated ? { kind: 'mate' } : checks >= 3 ? { kind: 'hunt', checks } : { kind: 'material', points: finalLead - before };
    return { index: i, saidAt: i, side: winner, san: m.san, file: f, wing, then, squares: [m.to] };
  }
  return null;
}
