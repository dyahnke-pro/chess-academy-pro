// THE GUARD THAT ONLY WORKS ON PAPER (danya b3 match, 6si_sctYAS0#30: "…a6
// fails because axb5 axb5 drops the a8 rook"): the move adds a guard to a
// unit of its side that the other side attacks, but taking back with that
// guard opens a line onto a piece of its own, which then falls. The guard
// does not really hold. Pure: chess.js and the legal static exchange.
import { Chess, type Square, type Color } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';

export interface PaperGuard { mover: Color; san: string; unit: string; capture: string; retake: string; loss: string; lossPiece: string; punish: string }

const V: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };

export function paperGuard(fenBefore: string, san: string): PaperGuard | null {
  let c: Chess; let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return null; }
  if (m.captured || c.inCheck()) return null;
  const me: Color = m.color; const them: Color = me === 'w' ? 'b' : 'w';
  const before = new Chess(fenBefore);
  for (const cap of c.moves({ verbose: true }).filter((x) => x.captured).sort((a, b) => V[a.piece] - V[b.piece])) {
    const u = cap.to as Square;
    // The moved unit is a NEW guard of the unit they take.
    if (!c.attackers(u, me).includes(m.to as Square) || before.attackers(u, me).includes(m.from as Square)) continue;
    const t = new Chess(c.fen()); t.move(cap.san);
    let retake;
    try { retake = t.move({ from: m.to, to: u, promotion: 'q' }); } catch { continue; }
    if (t.inCheck()) continue;
    // A piece of the mover's now falls that was safe before the take-back.
    const pre = new Chess(c.fen()); pre.move(cap.san);
    for (const x of t.moves({ verbose: true }).filter((y) => y.captured && y.captured !== 'p').sort((a, b) => V[b.captured!] - V[a.captured!])) {
      if (x.to === u) continue;
      const gain = legalSeeGainFor(t.fen(), x.to as Square, them);
      // Net for them over the whole sequence: what they took, less the piece
      // the take-back won, plus what falls after it.
      if (gain < 3 || V[cap.captured!] - V[cap.piece] + gain < 3) continue;
      if (legalSeeGainFor(pre.fen(), x.to as Square, them) >= 3) continue;
      return { mover: me, san: m.san, unit: u, capture: cap.san, retake: retake.san, loss: x.to, lossPiece: x.captured!, punish: x.san };
    }
  }
  return null;
}
