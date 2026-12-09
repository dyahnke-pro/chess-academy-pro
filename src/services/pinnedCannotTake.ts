// THE PINNED PIECE THAT CANNOT TAKE (danya b3 match, 475QvJRimkI#124: "Bc5 is
// safe: the pinned d7 knight cannot capture it"; #120/#121: "with Nd7 pinned
// dxe5 now works — …Nxe5 is illegal"): the moved unit stands on a square a
// piece of the other side attacks, but no legal move of theirs takes it,
// because that attacker is pinned to its king. The pin is the move's
// purpose: it is why the move works. Pure: chess.js.
import { Chess, type Square, type Color } from 'chess.js';

export interface PinnedCannotTake { mover: Color; san: string; to: string; capture: boolean; pinned: string; pinnedPiece: string; pinner: string; pinnerPiece: string; king: string }

function pinnerOf(c: Chess, sq: string, owner: Color): { pinner: string; king: string } | null {
  const king = c.findPiece({ type: 'k', color: owner })[0];
  if (!king) return null;
  const df = Math.sign(sq.charCodeAt(0) - king.charCodeAt(0)); const dr = Math.sign(Number(sq[1]) - Number(king[1]));
  const ddf = sq.charCodeAt(0) - king.charCodeAt(0); const ddr = Number(sq[1]) - Number(king[1]);
  if (!(ddf === 0 || ddr === 0 || Math.abs(ddf) === Math.abs(ddr))) return null;
  const diag = df !== 0 && dr !== 0;
  let f = sq.charCodeAt(0) + df; let r = Number(sq[1]) + dr;
  while (f >= 97 && f <= 104 && r >= 1 && r <= 8) {
    const s = `${String.fromCharCode(f)}${r}`; const p = c.get(s as Square);
    if (p) {
      if (p.color === owner) return null;
      if (p.type === 'q' || (diag ? p.type === 'b' : p.type === 'r')) return { pinner: s, king };
      return null;
    }
    f += df; r += dr;
  }
  return null;
}

export function pinnedCannotTake(fenBefore: string, san: string): PinnedCannotTake | null {
  let c: Chess; let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return null; }
  if (c.inCheck()) return null;
  const me: Color = m.color; const them: Color = me === 'w' ? 'b' : 'w';
  const geo = c.attackers(m.to as Square, them);
  if (geo.length === 0) return null;
  // A quiet move stays safe only when nothing takes it; a capture's take-back
  // by the pinned piece is the point even when another piece can take.
  const takers = c.moves({ verbose: true }).filter((x) => x.to === m.to);
  if (!m.captured && takers.length > 0) return null;
  for (const s of geo) {
    const p = c.get(s);
    if (!p || p.type === 'k' || takers.some((x) => x.from === s)) continue;
    const pin = pinnerOf(c, s, them);
    if (!pin) continue;
    return { mover: me, san: m.san, to: m.to, capture: !!m.captured, pinned: s, pinnedPiece: p.type, pinner: pin.pinner, pinnerPiece: c.get(pin.pinner as Square)?.type ?? 'q', king: pin.king };
  }
  return null;
}
