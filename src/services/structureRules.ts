// RULES OF THUMB FROM THE PAWN STRUCTURE (David 2026-12-04, the Alapin
// comparison): Naroditsky teaches the structure's rules as it appears — "trades
// favour the side playing against the isolated pawn", "wait for the f8 bishop
// to move, then take on c5, so it moves twice". Each rule here is read off the
// board alone (chess.js), for whichever side it serves, and worded from the
// student's seat. Nothing here is an engine claim.
import { Chess, type Square } from 'chess.js';

export type StructureRuleKey = 'iqp-against' | 'iqp-owner' | 'iqp-coming' | 'iqp-tempo';

export interface StructureRule {
  key: StructureRuleKey;
  /** Whose rule it is — the side it helps. */
  side: 'w' | 'b';
  text: string;
  squares: string[];
}

const FILES = 'abcdefgh';

function pawnsOn(c: Chess, side: 'w' | 'b', file: string): Square[] {
  const out: Square[] = [];
  for (let r = 1; r <= 8; r++) {
    const sq = `${file}${r}` as Square;
    const p = c.get(sq);
    if (p && p.type === 'p' && p.color === side) out.push(sq);
  }
  return out;
}

/** The isolated d-pawn of `side`, when it has one (no c- or e-pawn of its own). */
function isolatedD(c: Chess, side: 'w' | 'b'): Square | null {
  const d = pawnsOn(c, side, 'd');
  if (d.length !== 1) return null;
  if (pawnsOn(c, side, 'c').length || pawnsOn(c, side, 'e').length) return null;
  return d[0];
}

/** The rules the board shows, for both sides, in the student's words. */
export function structureRules(fen: string, student: 'w' | 'b'): StructureRule[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const out: StructureRule[] = [];
  const whose = (side: 'w' | 'b'): string => (side === student ? 'your' : 'their');
  const who = (side: 'w' | 'b'): string => (side === student ? 'you' : 'they');
  const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
  for (const owner of ['w', 'b'] as const) {
    const other = owner === 'w' ? 'b' : 'w';
    const iso = isolatedD(c, owner);
    if (iso) {
      const rank = Number(iso[1]);
      const front = `d${owner === 'w' ? rank + 1 : rank - 1}`;
      out.push({ key: 'iqp-against', side: other, squares: [iso, front],
        text: `${cap(whose(owner))} pawn on ${iso} is isolated. Trades favour ${who(other)}: the more pieces come off, the weaker that pawn gets — and ${front}, the square in front of it, is a home for ${whose(other)} knight that no pawn can chase.` });
      out.push({ key: 'iqp-owner', side: owner, squares: [iso],
        text: `${cap(who(owner))} want the opposite: keep the pieces on and play actively, because the pawn on ${iso} gives ${whose(owner)} pieces the squares beside it.` });
      continue;
    }
    // COMING: the d-pawn's only neighbour is a c-pawn the other side's d-pawn
    // can take. Once it does, the d-pawn stands alone.
    const d = pawnsOn(c, owner, 'd');
    const cs = pawnsOn(c, owner, 'c');
    if (d.length === 1 && cs.length === 1 && pawnsOn(c, owner, 'e').length === 0) {
      const cp = cs[0];
      const dir = other === 'w' ? -1 : 1;
      const taker = `d${Number(cp[1]) + dir}` as Square;
      const tp = c.get(taker);
      if (tp && tp.type === 'p' && tp.color === other) {
        out.push({ key: 'iqp-coming', side: other, squares: [d[0], cp],
          text: `Once ${who(other)} take on ${cp}, ${whose(owner)} pawn on ${d[0]} will stand alone — an isolated pawn that ${who(other)} can play against.` });
        // THE TEMPO RULE: the bishop that would take back on c5/c4 still at home.
        const home = owner === 'b' ? 'f8' : 'f1';
        const b = c.get(home as Square);
        if (b && b.type === 'b' && b.color === owner) {
          out.push({ key: 'iqp-tempo', side: other, squares: [cp, home],
            text: `No rush to take on ${cp}: ${whose(owner)} bishop on ${home} would take back in one move. Wait until it has moved — then the capture makes it move twice, and ${who(other)} win a tempo.` });
        }
      }
    }
  }
  return out;
}
export { FILES };
