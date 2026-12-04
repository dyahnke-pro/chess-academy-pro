// opponentIntent — what the opponent WANTS, branched (G0). The other half of the
// discussion (David 2026-08-27, locked; doc §4.0b).
//
// When it's the opponent's move, a real coach thinks WITH you from their side:
// "he's looking at Ng5 — be ready for it." And, played out: "if he takes, you
// recapture; if he retreats, you grab the centre." The branched form is robust
// to our throttled engine — it enumerates the replies that matter, so whatever
// the (weaker) engine actually plays, you already heard the plan.
//
// THE CHEAP TRICK: the opponent's fan (they're to move) already carries the
// student's reply — it's ply 2 of each PV. So `moves[0]` is the opponent's idea
// and `moves[1]` is the student's answer to it, straight from the lines we paid
// for. No extra search. We narrate the IDEAL (the engine's top choice for them),
// not what the throttled engine will actually play — the gap between the two
// becomes the lesson elsewhere. G0: the moves are Stockfish; this only orders
// and names them.
import { Chess } from 'chess.js';
import type { StockfishAnalysis } from '../types';
import { openSentence } from '../utils/openSentence';

export interface OpponentPlan {
  /** The opponent's candidate move (SAN) — their idea. */
  opponentMove: string;
  /** The student's best answer to it (SAN, ply 2 of the PV) — null if the line
   *  is only one ply deep. */
  studentReply: string | null;
  /** Eval of this line (white-POV cp; mate → ±100000). */
  evalCp: number;
  /** The squares their idea moves between — coupled HERE, where the UCI is in
   *  hand, so a consumer never has to re-parse the SAN to learn the geometry
   *  (CLAUDE.md §G4.5.1: never scrape squares back out of prose). */
  squares: readonly string[];
}

export interface OpponentIntent {
  /** The opponent's top plans, most-likely first (best line first). */
  plans: OpponentPlan[];
}

function uciToSan(fen: string, uci: string): string | null {
  try {
    const c = new Chess(fen);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return m ? m.san : null;
  } catch { return null; }
}

const DEFAULT_MAX = 2;

/**
 * Build the opponent's intent from the fan at a position where the OPPONENT is to
 * move. Reads each top line's `moves[0]` (their idea) and `moves[1]` (your reply)
 * straight from the PV. Returns the top `max` (default 2) plans, or null when the
 * fan is empty / unreadable.
 */
export function buildOpponentIntent(input: {
  analysis: Pick<StockfishAnalysis, 'topLines'>;
  /** The position with the OPPONENT to move. */
  fen: string;
  max?: number;
}): OpponentIntent | null {
  const { fen } = input;
  const max = input.max ?? DEFAULT_MAX;
  const lines = [...(input.analysis.topLines ?? [])]
    .sort((a, b) => a.rank - b.rank)
    .filter((l) => l.moves.length > 0);
  if (lines.length === 0) return null;

  const plans: OpponentPlan[] = [];
  for (const l of lines.slice(0, max)) {
    const opponentMove = uciToSan(fen, l.moves[0]);
    if (!opponentMove) continue;
    let studentReply: string | null = null;
    if (l.moves[1]) {
      try {
        const c = new Chess(fen);
        c.move({ from: l.moves[0].slice(0, 2), to: l.moves[0].slice(2, 4), promotion: l.moves[0][4] });
        studentReply = uciToSan(c.fen(), l.moves[1]);
      } catch { studentReply = null; }
    }
    const evalCp = l.mate != null ? (l.mate > 0 ? 100000 : -100000) : l.evaluation;
    // De-dup: two lines can share a first move (rare with MultiPV, but guard).
    const squares = [l.moves[0].slice(0, 2), l.moves[0].slice(2, 4)];
    if (!plans.some((p) => p.opponentMove === opponentMove)) plans.push({ opponentMove, studentReply, evalCp, squares });
  }
  return plans.length ? { plans } : null;
}

/**
 * The intent as a board-true fact: the opponent's strongest idea, with the
 * student's reply WITHHELD so they find it (guide-don't-tell — every live
 * surface is the student's own game). '' when there's nothing to say.
 *
 * The branched "you'll want Y ready; if instead Z, then W" form was deleted
 * 2026-09-30 (G8.5): its contract limited it to demo surfaces, and no demo
 * surface ever called it.
 */
export function opponentIntentFacts(oi: OpponentIntent, why: string | null): string {
  const p0 = oi.plans[0];
  if (!p0) return '';
  // 🔴 AND IT SAYS WHAT THE MOVE DOES (2026-12-04). "Keep an eye on the
  // opponent's Nf6 — that's their strongest try here" is a bare conclusion:
  // the student is told to watch a move and never told why it is the one. It
  // was the largest block of whyless facts on the review walk — 15 of 57 —
  // and the answer is a computer the coach already owns, so `why` is the
  // move's own leading fundamental, read by the SAME `computeMoveFundamentals`
  // every surface reads for a move's job, seated for the opponent by the
  // caller. Null where the move earns no fundamental; the bare form stands.
  //
  // A SPOKEN SENTENCE OPENS WITH ITS CAPITAL. This clause ends in a full stop,
  // so it is always said as its own sentence — and it was said lower-case
  // wherever a fact ran before it: "…nothing guards it. keep an eye on the
  // opponent's Bxa1 — …". `latentDanger` opens its own clause for exactly this
  // reason; this one never did.
  // 🔒 NO MECHANISM, NO SENTENCE. `why` is REQUIRED, and '' when it is null:
  // "Keep an eye on the opponent's Qd7 — that's their strongest try here" is a
  // pointer with nothing behind it, and the rule is explicit — "a fact with no
  // mechanism is never spoken as teaching, only as a linked support, or not at
  // all" (CLAUDE.md, EVERY FACT KNOWS ITS BOARD §2). Seven of the review
  // walk's bare facts were this sentence on a quiet move that earns no
  // fundamental. Empty > generic: the quiet move says nothing rather than
  // telling the student to watch something for no stated reason.
  const lead = why?.trim().replace(/[.;]+$/, '');
  if (!lead) return '';
  return openSentence(`keep an eye on the opponent's ${p0.opponentMove} — it ${lead}, and that's their strongest try here.`);
}
