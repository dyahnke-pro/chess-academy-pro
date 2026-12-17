// THE ROADS ANOTHER MOVE ORDER OPENS (mirror PmStO-m1Eu4 #3, #0): at a book
// board, the student's other main moves in master games, and the openings
// each leads into by the masters' own answers — named by the opening table
// (`openings-lichess.json`, the line's exact moves), counted by the masters'
// book (`mastersMovesSync`). Never the engine's move: the roads are the moves
// masters play. Pure once the book is in memory.
import { Chess } from 'chess.js';
import openingsDb from '../data/openings-lichess.json';
import { mastersMovesSync } from './masterPlayLookup';

const NAMES = new Map<string, string>((openingsDb as Array<{ name: string; pgn: string }>).map((e) => [e.pgn, e.name]));
const nameOf = (sans: readonly string[]): string | null => NAMES.get(sans.join(' ')) ?? null;

export interface Road {
  /** The masters' answer and its share of the master games after the alternative. */
  reply: string; share: number;
  /** The opening the answer names. */
  name: string;
  /** Inside that road: after the near-forced moves (each 90% or more), the
   *  student's own choices that name a new opening, with their share. */
  later: { run: string[]; choices: Array<{ san: string; share: number; name: string }> } | null;
}
export interface AltRoads {
  /** The other move, its share of master games at the board, and its own name. */
  alt: string; share: number; name: string | null; games: number;
  roads: Road[];
}

const total = (ms: ReadonlyArray<{ games: number }>): number => ms.reduce((s, m) => s + m.games, 0);
const after = (fen: string, san: string): string | null => { try { const c = new Chess(fen); c.move(san); return c.fen(); } catch { return null; } };

/** `history`: the game's moves from the start to `fenBefore` (the names are
 *  the table's lines from the start). */
export function altMoveRoads(fenBefore: string, san: string, history: readonly string[]): AltRoads[] {
  // past the first moves (a first move's alternatives are every opening there is) and inside the book
  if (history.length < 2 || history.length > 12) return [];
  const here = mastersMovesSync(fenBefore);
  if (!here) return [];
  const n = total(here);
  if (n < 10000) return [];
  const out: AltRoads[] = [];
  for (const m of here) {
    if (m.san === san || m.games / n < 0.2) continue;
    const line = [...history, m.san];
    const fa = after(fenBefore, m.san);
    if (!fa) continue;
    const own = nameOf(line);
    const replies = mastersMovesSync(fa);
    if (!replies) continue;
    const rn = total(replies);
    if (rn < 1000) continue;
    const roads: Road[] = [];
    for (const r of replies) {
      const share = r.games / rn;
      if (share < 0.2) continue;
      const nm = nameOf([...line, r.san]);
      if (!nm || nm === own) continue;
      // the near-forced run inside the road, then the student's named choices
      let f = after(fa, r.san); const run: string[] = []; const path = [...line, r.san];
      let later: Road['later'] = null;
      for (let k = 0; f && k < 3; k += 1) {
        const ms = mastersMovesSync(f); if (!ms) break;
        const t = total(ms); if (t < 1000) break;
        const top = ms[0];
        if (top.games / t >= 0.9) { run.push(top.san); path.push(top.san); f = after(f, top.san); continue; }
        // a branch: the side to move here must be the student's (the alternative's side)
        if ((path.length - line.length) % 2 === 0) break;
        const choices = ms.filter((x) => x.games / t >= 0.1).flatMap((x) => { const nn = nameOf([...path, x.san]); return nn && nn !== nm && !nn.startsWith(nm) ? [{ san: x.san, share: x.games / t, name: nn }] : []; });
        if (choices.length > 0) later = { run: [...run], choices };
        break;
      }
      roads.push({ reply: r.san, share, name: nm, later });
    }
    if (roads.length > 0) out.push({ alt: m.san, share: m.games / n, name: own, games: n, roads });
  }
  return out;
}
