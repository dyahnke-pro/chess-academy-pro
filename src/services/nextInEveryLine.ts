// THE PLAN THAT LIVES ONLY INSIDE THE LINES (danya b3r6, the labellers' first
// partial gap across games 26–34: "…g3 is next whatever White does", "Ba3 to
// keep pressure on d6", "the bishop simply drops back to e3"): after the
// move, the engine's top answers of the other side (MultiPV, each line one
// reply) are each followed by the SAME move of the mover — within the mover's
// next two moves. Then it is not a detail of one line but the plan on the
// board as it stands, said whatever they answer.
//
// Pure: the engine lines are handed in (the read of the board after the move,
// the other side to move). Null when fewer than two lines agree.
import { Chess } from 'chess.js';
import type { AnalysisLine } from '../types';
import { expectedScore } from './winChance';

export interface NextInEveryLine { mover: 'w' | 'b'; san: string; uci: string; replies: string[]; of: number; soon: boolean }

/** A line's moves as SANs from `fen`, up to `n` plies. */
function sansOf(fen: string, uci: readonly string[], n: number): string[] {
  const out: string[] = [];
  try {
    const c = new Chess(fen);
    for (const u of uci.slice(0, n)) out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
  } catch { /* the legal prefix */ }
  return out;
}

export function nextInEveryLine(fenBefore: string, san: string, after: readonly AnalysisLine[]): NextInEveryLine | null {
  let c: Chess; let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return null; }
  const fenAfter = c.fen();
  // Out of the opening: development there has its own facts.
  if (Number(fenBefore.split(' ')[5] ?? 0) <= 12) return null;
  // Real alternatives only: the lines within a pawn of their best answer.
  // (in expected score, so two lines of a won game count as one standing).
  const cpOf = (l: AnalysisLine): number => (l.mate != null ? (l.mate > 0 ? 100_000 : -100_000) : l.evaluation ?? 0);
  const top = after[0] ? cpOf(after[0]) : 0;
  const lines = after.filter((l) => (l.moves?.length ?? 0) >= 2 && Math.abs(expectedScore(cpOf(l)) - expectedScore(top)) <= 0.05);
  if (lines.length < 2) return null;
  // The mover's next two moves in each line (plies 1 and 3), with the reply.
  const seen = new Map<string, { replies: Set<string>; soon: number; san: string }>();
  for (const l of lines) {
    const sans = sansOf(fenAfter, l.moves, 4);
    if (sans.length < 2) continue;
    const reply = sans[0];
    for (const k of [1, 3]) {
      const u = l.moves[k];
      if (!u || !sans[k]) continue;
      // Not a recapture of what their reply took, not a check answer forced on the mover.
      const replyTo = l.moves[0].slice(2, 4);
      if (k === 1 && u.slice(2, 4) === replyTo && sans[k].includes('x')) continue;
      // A plan move, not a capture or a check (those are the tactic's own facts).
      if (sans[k].includes('x') || (/[+#]/.test(sans[k]) && /^[A-Z]/.test(sans[k]))) continue;
      const e = seen.get(u) ?? { replies: new Set<string>(), soon: 0, san: sans[k] };
      if (!e.replies.has(reply)) { e.replies.add(reply); if (k === 1) e.soon += 1; }
      seen.set(u, e);
    }
  }
  let best: [string, { replies: Set<string>; soon: number; san: string }] | null = null;
  for (const [u, e] of seen) {
    // Next move, after three or more of their answers and most of the lines.
    if (e.soon < 3 || e.soon * 5 < lines.length * 3) continue;
    if (!best || e.replies.size > best[1].replies.size || (e.replies.size === best[1].replies.size && e.soon > best[1].soon)) best = [u, e];
  }
  if (!best) return null;
  return { mover: m.color, san: best[1].san, uci: best[0], replies: [...best[1].replies], of: lines.length, soon: best[1].soon === best[1].replies.size };
}
