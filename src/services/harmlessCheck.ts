// THE HARMLESS CHECK (his "…Qe4+ is a paper tiger: block with a bishop or
// move the king"): after a check, the side in check can block it with a
// knight or bishop that is safe there (the legal exchange does not win it),
// and no piece of the defender is left hanging to the checker after the block
// that the check also attacked. A block by a piece still at home develops it.
// Pure (chess.js and the legal exchange read). Data only; `teachingSentence`
// words it.
import { Chess, type Color } from 'chess.js';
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
}

const HOME: Record<Color, ReadonlySet<string>> = {
  w: new Set(['b1', 'c1', 'f1', 'g1']),
  b: new Set(['b8', 'c8', 'f8', 'g8']),
};

/** `fen`: the board right after the check (the defender to move). */
export function harmlessCheck(fen: string): HarmlessCheck | null {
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
  for (const m of c.moves({ verbose: true })) {
    if (m.piece !== 'n' && m.piece !== 'b') continue;
    if (m.captured || m.to === checkers[0]) continue;
    const after = new Chess(fen);
    try { after.move(m.san); } catch { continue; }
    if (legalSeeGainFor(after.fen(), m.to, checker) > 0) continue;
    // Nothing else of the defender's is left for the checking piece to take.
    const loose = after.moves({ verbose: true }).some((r) => r.from === checkers[0] && !!r.captured && legalSeeGainFor(after.fen(), r.to, checker) > 0);
    if (loose) continue;
    blocks.push(m.san);
    if (HOME[defender].has(m.from)) developing.push(m.san);
  }
  if (blocks.length === 0) return null;
  return { defender, checker: checkers[0], blocks, developing };
}
