// THE ROUTE TO PILE ON (Danya video 6: "…Nd7 and on to f6", his mating-net
// read, which the engine does not bear out — the true point of the route is a
// second attacker on a pawn): a knight or bishop move whose next own move in
// the engine's line, by the same piece, lands it on a safe square from which
// it hits a unit of theirs that another of the mover's units already hits —
// so the route piles on. Read on the boards of the engine's line after the
// move (chess.js). Both seats.
import { Chess, type Square } from 'chess.js';
import { occupant } from '../utils/occupant';

export interface RoutePileOn {
  san: string;
  piece: string;
  /** Where the piece goes next in the line, and the moves before it. */
  to: string;
  target: { piece: string; square: string };
  /** The other unit already on the target there (on the landing board). */
  partner: { piece: string; square: string; sameNow: boolean };
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const mv = (c: Chess, u: string) => { try { return c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; } };

/** `line`: the engine's best line after the move, UCI, the reply first. */
export function routePileOn(fenBefore: string, san: string, line: readonly string[]): RoutePileOn | null {
  const c = new Chess(fenBefore);
  let m;
  try { m = c.move(san); } catch { return null; }
  if (!m || m.captured || !['n', 'b'].includes(m.piece) || c.inCheck()) return null;
  const them = m.color === 'w' ? 'b' : 'w';
  const before = new Chess(fenBefore);
  for (let k = 0; k + 1 < line.length && k < 4; k += 2) {
    const r = mv(c, line[k]);
    if (!r || r.captured || r.to === m.to) return null;
    const hitFrom = (sq: string): Set<string> => new Set(c.board().flat().filter((x): x is NonNullable<typeof x> => !!x && x.color === them && x.type !== 'k' && c.attackers(x.square, m.color).includes(sq as Square)).map((x) => x.square));
    const was = hitFrom(m.to);
    const n = mv(c, line[k + 1]);
    if (!n || n.color !== m.color) return null;
    if (n.from !== m.to) continue;
    if (n.captured || c.inCheck()) return null;
    // A safe landing: no pawn of theirs hits it, and it is guarded at least as often as hit.
    const att = c.attackers(n.to, them);
    if (att.some((s) => c.get(s)?.type === 'p')) return null;
    if (att.length > c.attackers(n.to, m.color).length) return null;
    for (const x of c.board().flat()) {
      if (!x || x.color !== them || x.type === 'k' || was.has(x.square)) continue;
      const by = c.attackers(x.square, m.color);
      if (!by.includes(n.to)) continue;
      const others = by.filter((s) => s !== (n.to));
      if (others.length === 0) continue;
      const pt = others.map((s) => ({ s, p: occupant(c, s) })).sort((a, b) => VALUE[a.p.type] - VALUE[b.p.type])[0];
      const nowAt = before.get(pt.s);
      return { san: m.san, piece: n.piece, to: n.to, target: { piece: x.type, square: x.square },
        partner: { piece: pt.p.type, square: pt.s, sameNow: !!nowAt && nowAt.type === pt.p.type && nowAt.color === m.color } };
    }
    return null;
  }
  return null;
}

export const routePileOnSquares = (x: RoutePileOn): string[] => [x.to, x.target.square, x.partner.square];
