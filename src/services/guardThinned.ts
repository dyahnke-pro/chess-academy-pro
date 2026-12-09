// A GUARD TAKEN AWAY (danya b3r6, Nd2NeAbF3k8#74/#220: "…a5, and the knight on
// b6 is a little looser — only the c-pawn guards it now"): a pawn move takes
// its guard off one of its own pieces, leaving that piece with a single guard
// (or none). Pure: chess.js only.
import { Chess, type Color, type Square } from 'chess.js';

export interface GuardThinned { mover: Color; pawnFrom: string; pawnTo: string; piece: string; square: string; left: Array<{ piece: string; square: string }> }

export function guardThinned(fenBefore: string, san: string): GuardThinned | null {
  let before: Chess; let after: Chess; let m;
  try { before = new Chess(fenBefore); after = new Chess(fenBefore); m = after.move(san); } catch { return null; }
  if (m.piece !== 'p' || m.captured) return null;
  for (const row of before.board()) for (const p of row) {
    if (!p || p.color !== m.color || p.type === 'p' || p.type === 'k') continue;
    const was = before.attackers(p.square, m.color);
    if (!was.includes(m.from as Square)) continue;
    const now = after.attackers(p.square, m.color);
    if (now.length > 1 || was.length < 2) continue;
    return { mover: m.color, pawnFrom: m.from, pawnTo: m.to, piece: p.type, square: p.square,
      left: now.map((s) => ({ piece: (after.get(s) as { type: string }).type, square: s })) };
  }
  return null;
}
