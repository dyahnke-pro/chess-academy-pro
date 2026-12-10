// A GUARD TAKEN AWAY — the ONE reader of "the move took a guard off its own
// unit" (danya b3r6, Nd2NeAbF3k8#74/#220: "…a5, and the knight on b6 is a
// little looser — only the c-pawn guards it now"; KwbAHRLJ1RY#183: "Rb7 would
// defend the b5 pawn, but it leaves the d6 pawn without a defender"). The
// moved unit (any but the king) guarded a unit of its side, and after the
// move that unit has one guard or none:
//   • a PIECE left with one guard (or none) by a pawn step — it is looser;
//   • any UNIT the enemy attacks left with only its KING to guard it
//     (`kingLeft`) — the worst guard; one more attacker and it falls.
// The standing read beside it, "a unit guarded only by its king", is
// `kingOnlyGuards` (also read by situationLesson's king-lone-defender).
// Pure: chess.js only.
import { Chess, type Color, type Square } from 'chess.js';

export interface GuardThinned {
  mover: Color;
  /** The unit that moved (its type and the squares). */
  moved: string; from: string; to: string;
  /** The unit that lost the guard. */
  piece: string; square: string;
  /** The guards it still has. */
  left: Array<{ piece: string; square: string }>;
  /** Only the king is left guarding it. */
  kingLeft: boolean;
  /** An enemy unit that attacks it, when one does. */
  attacker: { piece: string; square: string } | null;
}

/** The units of `owner` (not the king) whose one guard is their own king. */
export function kingOnlyGuards(c: Chess, owner: Color): Square[] {
  const out: Square[] = [];
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color !== owner || p.type === 'k') continue;
    const g = c.attackers(p.square, owner);
    if (g.length === 1 && c.get(g[0])?.type === 'k') out.push(p.square);
  }
  return out;
}

export function guardThinned(fenBefore: string, san: string): GuardThinned | null {
  let before: Chess; let after: Chess; let m;
  try { before = new Chess(fenBefore); after = new Chess(fenBefore); m = after.move(san); } catch { return null; }
  if (m.piece === 'k' || (m.piece === 'p' && m.captured)) return null;
  const them: Color = m.color === 'w' ? 'b' : 'w';
  const kingAlone = new Set(kingOnlyGuards(after, m.color));
  for (const row of after.board()) for (const p of row) {
    if (!p || p.color !== m.color || p.type === 'k' || p.square === m.to) continue;
    const was = before.attackers(p.square, m.color);
    if (!was.includes(m.from as Square) || was.length < 2) continue;
    const now = after.attackers(p.square, m.color);
    if (now.length > 1) continue;
    const atk = after.attackers(p.square, them);
    const kingLeft = kingAlone.has(p.square) && atk.length > 0;
    // A pawn's step thins a piece; any move leaving only the king on an
    // attacked unit.
    if (!kingLeft && (m.piece !== 'p' || p.type === 'p')) continue;
    return { mover: m.color, moved: m.piece, from: m.from, to: m.to, piece: p.type, square: p.square,
      left: now.map((s) => ({ piece: (after.get(s) as { type: string }).type, square: s })), kingLeft,
      attacker: atk.length ? { piece: after.get(atk[0])?.type ?? 'p', square: atk[0] } : null };
  }
  return null;
}
