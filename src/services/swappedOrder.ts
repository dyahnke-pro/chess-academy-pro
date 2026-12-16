// THE SWAPPED ORDER (`moveOrder`'s second read): the board where a side's
// follow-up Y is played FIRST, instead of the move X it follows. One helper for
// every surface that makes the read — the lesson generator (its taught line's
// next own move) and the game record (`gameAnalysisService`: the engine's
// follow-up, the game's own next move, the best line's follow-up), so Review
// gets the same input the lesson gets (mirror build 11, 2026-12-16).
import { Chess } from 'chess.js';

/** Y played first on `fenBefore`: its UCI and the board after it (the other
 *  side to move). `follow` is a SAN or a UCI move. Null when Y is not legal
 *  there — the move before it is what makes it possible, and no read is made. */
export function followFirstBoard(fenBefore: string, follow: string): { uci: string; fen: string } | null {
  try {
    const c = new Chess(fenBefore);
    const isUci = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(follow);
    const clean = follow.replace(/[!?+#]+$/, '');
    const m = isUci ? c.move({ from: follow.slice(0, 2), to: follow.slice(2, 4), promotion: follow[4] }) : c.move(clean);
    return m ? { uci: `${m.from}${m.to}${m.promotion ?? ''}`, fen: c.fen() } : null;
  } catch { return null; }
}

/** The follow-ups a game record reads played first on a board (`fenBefore`,
 *  the board of the move `playedSan`), each legal there and none the move
 *  played:
 *  - the mover's next move in the engine's line after the move (`lineAfter`,
 *    UCI, the reply first: its second move) — `followFirst`;
 *  - the mover's own next move in the game (`gameNextOwn`, SAN) — the alts;
 *  - the best line's follow-up on this board (`bestLine`, UCI, the best move
 *    first: its third move) — the board ahead of the move before
 *    (`nextFollowFirst`).
 *  `already`: the moves the board's weighed reads hold (their line is that
 *  read already, so they are marked not to be read again). REQUIRED inputs; a caller with none answers null / []. */
export function orderFollowUps(
  fenBefore: string,
  playedSan: string,
  lineAfter: readonly string[] | null,
  gameNextOwn: string | null,
  bestLine: readonly string[] | null,
  already: ReadonlySet<string>,
): OrderFollowUp[] {
  const played = followFirstBoard(fenBefore, playedSan)?.uci ?? null;
  const out: OrderFollowUp[] = [];
  const roles: Array<[string | null, OrderFollowUp['role']]> = [[lineAfter?.[1] ?? null, 'line'], [gameNextOwn, 'game'], [bestLine?.[2] ?? null, 'ahead']];
  for (const [y, role] of roles) {
    if (!y) continue;
    const b = followFirstBoard(fenBefore, y);
    if (!b || b.uci === played || out.some((o) => o.uci === b.uci)) continue;
    out.push({ uci: b.uci, role, read: !already.has(b.uci) });
  }
  return out;
}

/** One follow-up and where it comes from: `line` the engine's line after the
 *  move, `game` the mover's next move in the game, `ahead` the best line's
 *  follow-up. `read`: false when the board's weighed reads already hold it
 *  (no new search; its role is still recorded). */
export interface OrderFollowUp { uci: string; role: 'line' | 'game' | 'ahead'; read: boolean }
