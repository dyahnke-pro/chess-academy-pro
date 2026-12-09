// THE MOVE THAT TAKES AWAY CASTLING (danya b3r6, KAH-POAsnyE#106: "Bc5 keeps
// White from castling short, because it covers g1"): the other side still has
// the right to castle on a wing, and the moved piece now hits a square their
// king must cross or land on there (f1/g1, d1/c1 for White; f8/g8, d8/c8 for
// Black), which nothing of the mover hit before. Pure: chess.js only.
import { Chess, type Color, type Square } from 'chess.js';

export interface CastleDenied { mover: Color; san: string; piece: string; from: string; to: string; wing: 'short' | 'long'; square: string }

const PATH: Record<Color, Record<'short' | 'long', string[]>> = {
  w: { short: ['g1', 'f1'], long: ['c1', 'd1'] },
  b: { short: ['g8', 'f8'], long: ['c8', 'd8'] },
};

export function castleDenied(fenBefore: string, san: string): CastleDenied | null {
  let before: Chess; let after: Chess; let m;
  try { before = new Chess(fenBefore); after = new Chess(fenBefore); m = after.move(san); } catch { return null; }
  if (m.piece === 'k' || m.piece === 'p') return null;
  const them: Color = m.color === 'w' ? 'b' : 'w';
  const rights = fenBefore.split(' ')[2] ?? '-';
  for (const wing of ['short', 'long'] as const) {
    const flag = them === 'w' ? (wing === 'short' ? 'K' : 'Q') : (wing === 'short' ? 'k' : 'q');
    if (!rights.includes(flag)) continue;
    for (const sq of PATH[them][wing]) {
      const nowBy = after.attackers(sq as Square, m.color);
      if (!nowBy.includes(m.to as Square)) continue;
      if (before.attackers(sq as Square, m.color).length > 0) continue;
      return { mover: m.color, san: m.san, piece: m.piece, from: m.from, to: m.to, wing, square: sq };
    }
  }
  return null;
}
