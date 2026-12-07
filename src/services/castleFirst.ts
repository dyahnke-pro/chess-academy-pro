// CASTLE FIRST (his "castle first to avoid annoying checks on b4"): the side
// to move can castle now, and the other side has safe checks against the king
// where it stands (a check whose piece the legal exchange does not win) that
// castling takes away. Castling now removes them; any other move leaves them
// on the board. Pure (chess.js and the legal exchange read). Data only;
// `teachingSentence` words it.
import { Chess, type Color } from 'chess.js';
import { legalSeeGainFor, asIfToMove } from './positionReadingService';

export interface CastleFirst {
  side: Color;
  /** The castling move ('O-O' or 'O-O-O'). */
  castle: string;
  /** Their safe checks now that castling takes away. */
  checks: string[];
}

/** The other side's checks on `fen` (as if `checker` were to move) whose
 *  checking piece the defender's legal exchange does not win. */
function safeChecks(fen: string, checker: Color): Array<{ san: string; to: string }> {
  const asIf = asIfToMove(fen, checker);
  if (!asIf) return [];
  let c: Chess;
  try { c = new Chess(asIf); } catch { return []; }
  const defender: Color = checker === 'w' ? 'b' : 'w';
  const out: Array<{ san: string; to: string }> = [];
  for (const m of c.moves({ verbose: true })) {
    if (!m.san.includes('+')) continue;
    const after = new Chess(asIf);
    try { after.move(m.san); } catch { continue; }
    if (legalSeeGainFor(after.fen(), m.to, defender) > 0) continue;
    out.push({ san: m.san, to: m.to });
  }
  return out;
}

export function castleFirst(fen: string): CastleFirst | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.inCheck() || c.isGameOver()) return null;
  const side = c.turn();
  const them: Color = side === 'w' ? 'b' : 'w';
  const castles = c.moves().filter((m) => m === 'O-O' || m === 'O-O-O');
  if (castles.length === 0) return null;
  const now = safeChecks(fen, them);
  if (now.length === 0) return null;
  for (const castle of castles) {
    const after = new Chess(fen);
    after.move(castle);
    const later = new Set(safeChecks(after.fen(), them).map((x) => x.to));
    const gone = now.filter((x) => !later.has(x.to));
    if (gone.length > 0) return { side, castle, checks: gone.map((x) => x.san) };
  }
  return null;
}
