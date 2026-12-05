// THE ROAD NOT TAKEN (WO-WHY-01, his Alapin speedrun on 4.exd5: "you can play
// e5, and that is an Advance French — or take on d5"): at a book move, the
// masters' other main move here leads into ANOTHER opening (its position names
// a different family), so the move played is a choice between openings, not
// just a move. Said with the name each road reaches; the counts are the
// masters' and stay with the Theory button.
//
// PURE: chess.js, the masters book read and the one opening namer.
import { Chess, type Color } from 'chess.js';
import { detectOpeningByOrder } from './openingDetectionService';
import { openingNameForBoard } from './openingAnnouncement';
import { isWaypointOpening } from './openingIdentity';

export interface RoadNotTaken {
  /** The move played, and the opening it keeps or reaches. */
  played: string; playedName: string;
  /** The masters' other main move, and the opening it would have reached. */
  alt: string; altName: string;
  side: Color;
}

/** An alternative counts as a road when masters play it in at least this
 *  share of the games at the position. */
export const ROAD_MIN_SHARE = 0.25;
/** …and in at least this many games (a thin book is no road). */
export const ROAD_MIN_GAMES = 50;

type MovesAt = (fen: string) => ReadonlyArray<{ san: string; games: number }> | null;

const family = (name: string): string => name.split(':')[0].trim();

function nameOf(history: readonly string[], fen: string): string | null {
  return openingNameForBoard(detectOpeningByOrder([...history]), fen, history.length).det?.name ?? null;
}

export function roadNotTaken(history: readonly string[], san: string, movesAt: MovesAt): RoadNotTaken | null {
  const c = new Chess();
  try { for (const s of history) c.move(s); } catch { return null; }
  const fenBefore = c.fen();
  const side = c.turn();
  const book = movesAt(fenBefore);
  if (!book || book.length < 2) return null;
  const total = book.reduce((n, m) => n + m.games, 0);
  if (total < ROAD_MIN_GAMES) return null;
  const strip = (s: string): string => s.replace(/[+#]/g, '');
  const playedRow = book.find((m) => strip(m.san) === strip(san));
  if (!playedRow || playedRow.games / total < ROAD_MIN_SHARE) return null;
  let played: string;
  try { played = c.move(san).san; } catch { return null; }
  const playedName = nameOf([...history, played], c.fen());
  c.undo();
  if (!playedName || isWaypointOpening(playedName)) return null;
  for (const m of book) {
    if (strip(m.san) === strip(san) || m.games < ROAD_MIN_GAMES || m.games / total < ROAD_MIN_SHARE) continue;
    let alt: string;
    try { alt = c.move(m.san).san; } catch { continue; }
    const altName = nameOf([...history, alt], c.fen());
    c.undo();
    if (!altName || isWaypointOpening(altName) || family(altName) === family(playedName)) continue;
    return { played, playedName, alt, altName, side };
  }
  return null;
}
