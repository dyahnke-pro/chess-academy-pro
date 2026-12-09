// TWO PIECES AIMED AT THE KING'S PAWN (danya b3r7, OE2pJpVVzYw#114: "the bishop
// and the queen are both aimed at the h7 pawn"): a pawn next to the king is
// hit by two pieces of the other side, one of them through its own piece in
// front (an x-ray that opens when that piece moves). Read on the board as it
// stands (the side to move is the attacker). Pure: chess.js only.
import { Chess, type Color, type Square } from 'chess.js';

export interface ShieldAim { attacker: Color; pawn: string; direct: { piece: string; square: string }; behind: { piece: string; square: string; through: string } }

const DIRS: Record<string, Array<[number, number]>> = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]],
};
const sqOf = (f: number, r: number): string => `${String.fromCharCode(97 + f)}${r + 1}`;

export function shieldAim(fen: string): ShieldAim | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  const me = b.turn(); const them: Color = me === 'w' ? 'b' : 'w';
  const king = b.findPiece({ type: 'k', color: them })[0];
  if (!king) return null;
  const kf = king.charCodeAt(0) - 97; const kr = Number(king[1]) - 1;
  for (let df = -1; df <= 1; df += 1) for (let dr = -1; dr <= 1; dr += 1) {
    const f = kf + df; const r = kr + dr;
    if ((df === 0 && dr === 0) || f < 0 || f > 7 || r < 0 || r > 7) continue;
    const sq = sqOf(f, r);
    const u = b.get(sq as Square);
    if (!u || u.type !== 'p' || u.color !== them) continue;
    const direct = b.attackers(sq as Square, me).map((s) => ({ piece: b.get(s)!.type, square: s as string }));
    if (direct.length === 0) continue;
    // An x-ray: a slider of mine behind exactly one piece of mine on a line to the pawn.
    for (const [ddf, ddr] of DIRS.q) {
      let ff = f + ddf; let rr = r + ddr; let through: string | null = null;
      while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {
        const s = sqOf(ff, rr); const p = b.get(s as Square);
        if (p) {
          if (p.color !== me) break;
          if (!through) { through = s; } else {
            const slides = (p.type === 'q' || (p.type === 'b' && ddf !== 0 && ddr !== 0) || (p.type === 'r' && (ddf === 0 || ddr === 0)));
            if (slides && !direct.some((d) => d.square === s)) {
              const front = b.get(through as Square)!;
              // The piece in front must be able to step off the line (it is not the pawn's own attacker on it).
              if (front.type !== 'k') return { attacker: me, pawn: sq, direct: direct[0], behind: { piece: p.type, square: s, through } };
            }
            break;
          }
        }
        ff += ddf; rr += ddr;
      }
    }
  }
  return null;
}
