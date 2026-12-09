// THE GUARD OF AN ENTRY SQUARE (his "if the black knight moves away, Rg4
// becomes possible"): a rook or queen of `side` has a quiet move to a square
// that one enemy knight or bishop alone keeps it off — with that guard gone,
// the square is safe and from it the piece hits an enemy unit that is loose
// or worth more than it. Board facts only (chess.js and the legal exchange);
// the renderer words it. One per side: the first rook, then queen, by square.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';

export interface EntryGuard {
  side: Color;
  piece: PieceSymbol; from: Square; to: Square; san: string;
  guard: { piece: PieceSymbol; square: Square };
  target: { piece: PieceSymbol; square: Square };
}

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

export function entryGuard(fen: string, side: Color): EntryGuard | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck()) return null;
  const them: Color = side === 'w' ? 'b' : 'w';
  const parts = fen.split(' '); parts[1] = side; parts[3] = '-';
  let mv: Chess;
  try { mv = new Chess(parts.join(' ')); } catch { return null; }
  if (mv.inCheck()) return null;
  for (const m of mv.moves({ verbose: true })) {
    if ((m.piece !== 'r' && m.piece !== 'q') || m.captured) continue;
    const att = mv.attackers(m.to as Square, them);
    if (att.length !== 1) continue;
    const g = mv.get(att[0] as Square);
    if (!g || (g.type !== 'n' && g.type !== 'b')) continue;
    // With the guard in place the square costs material.
    const now = new Chess(parts.join(' ')); now.move(m.san);
    if (legalSeeGainFor(now.fen(), m.to as Square, them) <= 0) continue;
    // Without it, the square is safe and hits something.
    const without = new Chess(parts.join(' '));
    without.remove(att[0] as Square);
    let w: Chess;
    try { w = new Chess(without.fen()); w.move({ from: m.from, to: m.to }); } catch { continue; }
    if (legalSeeGainFor(w.fen(), m.to as Square, them) > 0) continue;
    const flip = w.fen().split(' '); flip[1] = side; flip[3] = '-';
    let a: Chess;
    try { a = new Chess(flip.join(' ')); } catch { continue; }
    const target = a.moves({ verbose: true, square: m.to as Square }).find((x) => {
      if (!x.captured || x.captured === 'k') return false;
      const sq = x.to as Square;
      const loose = a.attackers(sq, them).length === 0;
      return loose || VALUE[x.captured] > VALUE[m.piece];
    });
    if (!target) continue;
    return { side, piece: m.piece, from: m.from as Square, to: m.to as Square, san: m.san,
      guard: { piece: g.type, square: att[0] as Square }, target: { piece: target.captured as PieceSymbol, square: target.to as Square } };
  }
  return null;
}
