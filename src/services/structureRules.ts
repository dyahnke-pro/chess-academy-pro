// RULES OF THUMB FROM THE PAWN STRUCTURE (David 2026-12-04, the Alapin
// comparison): Naroditsky teaches the structure's rules as it appears — "wait
// for the f8 bishop to move, then take on c5, so it moves twice", and the side
// with the isolated pawn keeps the pieces on. Read off the board alone
// (chess.js), for whichever side it serves; the renderer (`renderIqpRule`)
// writes the sentence. The side playing AGAINST the isolani is the structure
// plan's (`structureOf`: blockade it, trade toward it), never repeated here;
// a passed pawn is the fundamentals' "passed pawns must be pushed".
import { Chess, type Square, type Color } from 'chess.js';

export type StructureRuleKey = 'iqp-owner' | 'iqp-coming' | 'iqp-tempo' | 'rook-pair';

export interface StructureRule {
  key: StructureRuleKey;
  /** The side with the d-pawn, and the side the rule helps. */
  owner: Color;
  side: Color;
  pawn: string;
  cPawn: string | null;
  home: string | null;
  squares: string[];
}

function pawnsOn(c: Chess, side: Color, file: string): Square[] {
  const out: Square[] = [];
  for (let r = 1; r <= 8; r++) {
    const sq = `${file}${r}` as Square;
    const p = c.get(sq);
    if (p && p.type === 'p' && p.color === side) out.push(sq);
  }
  return out;
}

/** The isolated d-pawn of `side`, when it has one (no c- or e-pawn of its own). */
function isolatedD(c: Chess, side: Color): Square | null {
  const d = pawnsOn(c, side, 'd');
  if (d.length !== 1) return null;
  if (pawnsOn(c, side, 'c').length || pawnsOn(c, side, 'e').length) return null;
  return d[0];
}

/** The rules the board shows, for both sides. */
export function structureRules(fen: string): StructureRule[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const out: StructureRule[] = [];
  // TWO PIECES AGAINST A ROOK (his Alapin, after …Rxe5: "the presence of an
  // additional pair of rooks favours the side of the two pieces" — the rook
  // keeps the minor pieces anchored). The board alone: one side has two more
  // minor pieces, the other one more rook, queens equal, and each side still
  // has a rook of its own.
  {
    const count = (side: Color, t: string): Square[] => {
      const sq: Square[] = [];
      for (const row of c.board()) for (const x of row) if (x && x.color === side && x.type === t) sq.push(x.square);
      return sq;
    };
    for (const owner of ['w', 'b'] as const) {
      const other: Color = owner === 'w' ? 'b' : 'w';
      const minors = (s: Color): number => count(s, 'n').length + count(s, 'b').length;
      const rooks = count(owner, 'r'); const theirRooks = count(other, 'r');
      if (minors(owner) - minors(other) === 2 && theirRooks.length - rooks.length === 1 && rooks.length >= 1
        && count(owner, 'q').length === count(other, 'q').length) {
        out.push({ key: 'rook-pair', owner, side: owner, pawn: '', cPawn: null, home: null, squares: [...rooks, ...theirRooks] });
      }
    }
  }
  for (const owner of ['w', 'b'] as const) {
    const other: Color = owner === 'w' ? 'b' : 'w';
    const iso = isolatedD(c, owner);
    if (iso) {
      out.push({ key: 'iqp-owner', owner, side: owner, pawn: iso, cPawn: null, home: null, squares: [iso] });
      continue;
    }
    // COMING: the d-pawn's only neighbour is a c-pawn the other side's d-pawn
    // can take. Once it does, the d-pawn stands alone.
    const d = pawnsOn(c, owner, 'd');
    const cs = pawnsOn(c, owner, 'c');
    if (d.length !== 1 || cs.length !== 1 || pawnsOn(c, owner, 'e').length) continue;
    const cp = cs[0];
    const taker = `d${Number(cp[1]) + (other === 'w' ? -1 : 1)}` as Square;
    const tp = c.get(taker);
    if (!tp || tp.type !== 'p' || tp.color !== other) continue;
    out.push({ key: 'iqp-coming', owner, side: other, pawn: d[0], cPawn: cp, home: null, squares: [d[0], cp] });
    // THE TEMPO RULE: the bishop that would take back on the c-pawn's square
    // still at home.
    const home = owner === 'b' ? 'f8' : 'f1';
    const b = c.get(home as Square);
    if (b && b.type === 'b' && b.color === owner) {
      out.push({ key: 'iqp-tempo', owner, side: other, pawn: d[0], cPawn: cp, home, squares: [cp, home] });
    }
  }
  return out;
}
