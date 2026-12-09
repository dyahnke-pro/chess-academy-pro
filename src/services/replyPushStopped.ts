// THE PAWN PUSH THE MOVE STOPS (danya b3 match, AtNlFBWBWPw#26: "a4 is the
// corner pawn push that stops …b5 from working"; "…a5 prevents b4"): a pawn
// push of the other side that the engine's other lines on this board play
// (their reply in a line the mover did not choose, or their wanted move on
// the passed board), safe before the move, and losing material after it —
// the moved unit now takes part in winning it. Said as the move's purpose.
//
// Pure: chess.js, the legal static exchange, and the engine lines handed in.
import { Chess, type Square, type Color } from 'chess.js';
import type { AnalysisLine } from '../types';
import { legalSeeGainFor, asIfToMove } from './positionReadingService';

export interface ReplyPushStopped { mover: 'w' | 'b'; san: string; push: string; to: string; gain: number }

function pushesIn(fen: string, lines: readonly AnalysisLine[], theirPly: number[]): Set<string> {
  const out = new Set<string>();
  for (const l of lines) {
    try {
      const c = new Chess(fen);
      (l.moves ?? []).slice(0, Math.max(...theirPly) + 1).forEach((u, k) => {
        const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
        if (theirPly.includes(k) && m.piece === 'p' && !m.captured) out.add(`${m.from}${m.to}`);
      });
    } catch { /* the legal prefix */ }
  }
  return out;
}

export function replyPushStopped(fenBefore: string, san: string, before: readonly AnalysisLine[], passBefore: readonly AnalysisLine[]): ReplyPushStopped | null {
  let c: Chess; let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return null; }
  if (c.inCheck()) return null;
  const me: Color = m.color; const them: Color = me === 'w' ? 'b' : 'w';
  const mine = `${m.from}${m.to}`;
  const wanted = new Set<string>([
    ...pushesIn(fenBefore, before.filter((l) => l.moves?.[0] !== mine), [1, 3]),
    ...(asIfToMove(fenBefore, them) ? pushesIn(asIfToMove(fenBefore, them)!, passBefore, [0]) : []),
  ]);
  for (const u of wanted) {
    const from = u.slice(0, 2) as Square; const to = u.slice(2, 4) as Square;
    // Safe before: on the board before the move (their push played as if on turn), they lose nothing.
    const pb = asIfToMove(fenBefore, them); const pa = asIfToMove(c.fen(), them);
    if (!pb || !pa) continue;
    let gainBefore = 0; let gainAfter = 0; let pushSan = '';
    try { const b = new Chess(pb); b.move({ from, to }); gainBefore = legalSeeGainFor(b.fen(), to, me); } catch { continue; }
    try {
      const a = new Chess(pa); const pm = a.move({ from, to }); pushSan = pm.san;
      gainAfter = legalSeeGainFor(a.fen(), to, me);
      // A quiet advance, not a lever: the pushed pawn hits nothing of the
      // mover's (a push that hits a unit is a break, a trade the stop does not settle).
      const fileOf = to.charCodeAt(0); const ahead = Number(to[1]) + (them === 'w' ? 1 : -1);
      if ([fileOf - 1, fileOf + 1].some((fc) => { const sq = `${String.fromCharCode(fc)}${ahead}`; const p = fc >= 97 && fc <= 104 && ahead >= 1 && ahead <= 8 ? a.get(sq as Square) : null; return !!p && p.color === me && sq !== m.to; })) continue;
    } catch { continue; }
    if (gainBefore > 0 || gainAfter < 1 || /[+#]/.test(pushSan)) continue;
    return { mover: me, san: m.san, push: pushSan, to, gain: gainAfter };
  }
  return null;
}
