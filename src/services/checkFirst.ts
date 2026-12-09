// THE CHECK THROWN IN FIRST (danya b3r6, Lkxw7bVvnHs#163: "a check can be
// thrown in here"): on the board after the move, the side to move has a best
// move that is no check, and another top line of the engine opens with a
// quiet check (no capture) that leaves only one or two answers and then plays
// that same best move — as good, within a few points of expected score. The
// check costs nothing and the plan still comes: throw it in first.
//
// Pure: the engine's lines on the board after the move are handed in.
import { Chess } from 'chess.js';
import type { AnalysisLine } from '../types';
import { expectedScore } from './winChance';

export interface CheckFirst { actor: 'w' | 'b'; checkSan: string; answers: string[]; nextSan: string }

export function checkFirst(fenBefore: string, san: string, after: readonly AnalysisLine[]): CheckFirst | null {
  let c: Chess;
  try { c = new Chess(fenBefore); c.move(san); } catch { return null; }
  const fenAfter = c.fen();
  const actor = c.turn();
  const cpOf = (l: AnalysisLine): number => (l.mate != null ? (l.mate > 0 ? 100_000 : -100_000) : l.evaluation ?? 0);
  const best = after[0];
  if (!best?.moves?.[0]) return null;
  const bestUci = best.moves[0];
  const play = (uci: string, b: Chess) => b.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  let bestSan: string;
  try { const b = new Chess(fenAfter); bestSan = play(bestUci, b).san; } catch { return null; }
  if (/[+#]/.test(bestSan)) return null;
  for (const l of after.slice(1)) {
    if ((l.moves?.length ?? 0) < 3 || l.moves[2] !== bestUci) continue;
    if (Math.abs(expectedScore(cpOf(l)) - expectedScore(cpOf(best))) > 0.03) continue;
    try {
      const b = new Chess(fenAfter);
      const chk = play(l.moves[0], b);
      if (!/\+$/.test(chk.san) || chk.captured) continue;
      const answers = b.moves();
      if (answers.length === 0 || answers.length > 2) continue;
      play(l.moves[1], b);
      const next = play(l.moves[2], b);
      return { actor, checkSan: chk.san, answers, nextSan: next.san };
    } catch { continue; }
  }
  return null;
}
