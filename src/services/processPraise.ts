// PROCESS PRAISE (COACH-PERSONA §5): which step of the thought process found
// the student's good move, when a computer can prove it — never the person.
//   checked-threat — their last move made a threat, and the student's move
//                    answers it;
//   punished       — their last move left something, and the student's move
//                    takes it;
//   compared       — an only move / clear-best found at a real decision.
// Null when no process is provable: the page falls back to the plain earned
// praise. PURE.
import { Chess, type Square } from 'chess.js';
import { legalSeeGain } from './positionReadingService';
import { processPraiseLine, type ProcessKind } from './dnaRules';
import type { PriorMove } from './inaccuracyCall';

/** The side to move flipped (a null move): what THEY could do if it were
 *  their turn. Null when the flip is illegal (in check). */
function flipped(fen: string): string | null {
  const f = fen.split(' ');
  f[1] = f[1] === 'w' ? 'b' : 'w';
  f[3] = '-';
  const out = f.join(' ');
  try { const c = new Chess(out); return c.inCheck() ? null : out; } catch { return null; }
}

/** THEIR THREATS on a board where the student is to move: a mate in one, or
 *  a capture that wins material (the pin-aware exchange count). By squares. */
export function threatsOn(fen: string): Array<{ from: string; to: string; mate: boolean }> {
  const f = flipped(fen);
  return f ? threatsFor(f) : [];
}
/** The same, on a board where they are already to move. */
export function threatsFor(f: string): Array<{ from: string; to: string; mate: boolean }> {
  const c = new Chess(f);
  const out: Array<{ from: string; to: string; mate: boolean }> = [];
  for (const m of c.moves({ verbose: true })) {
    const sim = new Chess(f); sim.move(m.san);
    if (sim.isCheckmate()) { out.push({ from: m.from, to: m.to, mate: true }); continue; }
    if (m.captured && legalSeeGain(f, m.to as Square) > 0) out.push({ from: m.from, to: m.to, mate: false });
  }
  return out;
}

/** Did the student's move answer the threat their last move made? Their
 *  last move made a threat that was not there before it, and after the
 *  student's move none of their threats is left. */
export function answeredTheirThreat(prior: PriorMove, fenBefore: string, san: string): boolean {
  if (!prior) return false;
  try {
    const now = threatsOn(fenBefore);
    if (now.length === 0) return false;
    // The threat is the last move's: one that was not on the board before it.
    const had = new Set(threatsFor(prior.fenBefore).map((t) => t.to));
    if (!now.some((t) => !had.has(t.to))) return false;
    const after = new Chess(fenBefore);
    if (!after.move(san)) return false;
    // After the move THEY are to move: read their threats on that board as it
    // stands (threatsOn would flip it and read the student's own).
    return threatsFor(after.fen()).length === 0;
  } catch { return false; }
}

/** Did the student's move win what their last move left loose? */
export function punishedTheirMove(prior: PriorMove, fenBefore: string, san: string): boolean {
  if (!prior) return false;
  try {
    const m = new Chess(fenBefore).move(san);
    if (!m?.captured) return false;
    return legalSeeGain(fenBefore, m.to as Square) > 0;
  } catch { return false; }
}

export function processPraise(i: {
  prior: PriorMove; fenBefore: string; san: string;
  /** The grade's reason: 'only-move' / 'clear-best' mark a real decision. */
  reason: string | null; rot: number;
}): { kind: ProcessKind; text: string } | null {
  const kind: ProcessKind | null = punishedTheirMove(i.prior, i.fenBefore, i.san) ? 'punished'
    : answeredTheirThreat(i.prior, i.fenBefore, i.san) ? 'checked-threat'
    : i.reason === 'only-move' || i.reason === 'clear-best' ? 'compared' : null;
  return kind ? { kind, text: processPraiseLine(kind, i.rot) } : null;
}
