// THE HARMLESS CHECK (his "…Qe4+ is a paper tiger: block with a bishop or
// move the king"): after a check, the side in check can block it with a
// knight or bishop that is safe there (the legal exchange does not win it),
// and no piece of the defender is left hanging to the checker after the block
// that the check also attacked. A block by a piece still at home develops it.
// Pure (chess.js and the legal exchange read). Data only; `teachingSentence`
// words it.
import { Chess, type Color, type Square } from 'chess.js';
import { legalSeeGainFor } from './positionReadingService';

export interface HarmlessCheck {
  /** The side in check. */
  defender: Color;
  /** The checking piece's square. */
  checker: string;
  /** The safe blocks (SAN). */
  blocks: string[];
  /** The blocks that bring a piece off its starting square. */
  developing: string[];
  /** The blocks made by a piece that hung to the checking side before the
   *  check (his "the knight moves and answers the check at once"): the block
   *  saves it. Each: the block (SAN) and the square it left. */
  rescues: Array<{ san: string; from: string }>;
}

const HOME: Record<Color, ReadonlySet<string>> = {
  w: new Set(['b1', 'c1', 'f1', 'g1']),
  b: new Set(['b8', 'c8', 'f8', 'g8']),
};

/** `fen`: the board right after the check (the defender to move).
 *  `fenBefore`: the board the check was played on (the checker to move), when
 *  known — it says which blocking piece was hanging before the check. */
export function harmlessCheck(fen: string, fenBefore?: string | null): HarmlessCheck | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (!c.inCheck() || c.isGameOver()) return null;
  const defender = c.turn();
  const checker: Color = defender === 'w' ? 'b' : 'w';
  const king = c.board().flat().find((x) => x?.type === 'k' && x.color === defender)?.square;
  if (!king) return null;
  const checkers = c.attackers(king, checker);
  if (checkers.length !== 1) return null;
  const blocks: string[] = [];
  const developing: string[] = [];
  const rescues: Array<{ san: string; from: string }> = [];
  for (const m of c.moves({ verbose: true })) {
    if (m.piece !== 'n' && m.piece !== 'b') continue;
    if (m.captured || m.to === checkers[0]) continue;
    const after = new Chess(fen);
    try { after.move(m.san); } catch { continue; }
    if (legalSeeGainFor(after.fen(), m.to, checker) > 0) continue;
    // Nothing of the defender's is left for the checking side to win: a block
    // that leaves another piece hanging (…Nd7 while the knight on b5 still
    // hangs to the bishop) is no safe answer, whichever piece takes it.
    const loose = after.moves({ verbose: true }).some((r) => !!r.captured && legalSeeGainFor(after.fen(), r.to, checker) > 0);
    if (loose) continue;
    blocks.push(m.san);
    if (HOME[defender].has(m.from)) developing.push(m.san);
    if (fenBefore && legalSeeGainFor(fenBefore, m.from as Square, checker) > 0) rescues.push({ san: m.san, from: m.from });
  }
  if (blocks.length === 0) return null;
  return { defender, checker: checkers[0], blocks, developing, rescues };
}
