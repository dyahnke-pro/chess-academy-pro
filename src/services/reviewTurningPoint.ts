// reviewTurningPoint — the end-of-review "where did this game turn?" question
// (David 2026-07-11, approved with the review-questions design). Pure fact-
// computer over the review walk's segments: the candidates and the answer are
// COMPUTED from the eval record (G0) — the student self-assesses, the board
// grades. The question is asked once per game, at the end of the walk.
//
// WHICH MOVES TURNED A GAME is not decided here: the ONE ranking is
// `turningPoints.rankTurns` (winning chance lost, either side — OS-11 census 5).
// This file keeps the move labels and the critical-moment question.

export interface TurningPointSegmentLike {
  ply: number;
  moveNumber: number;
  san: string;
  playerColor: 'white' | 'black';
  /** White-POV centipawns, as the review walk carries them. */
  evalBefore: number | null;
  evalAfter: number | null;
  classification: string | null;
  /** The position the mover FACED (before the move) — so the card can preview
   *  the board at a candidate before the student commits (David 2026-07-19:
   *  "give board context, step the board to each candidate"). */
  fenBefore?: string;
}

export function moveLabel(s: TurningPointSegmentLike): string {
  return `${s.moveNumber}${s.playerColor === 'black' ? '…' : '.'} ${s.san}`;
}

/**
 * The same locator, SPOKEN. `moveLabel` is right on a chip and wrong in the
 * voice: the TTS sanitizer expands the SAN but leaves the number prefix, so
 * "12. Ne5" is read "twelve knight to e5" — the robotic move-number prefix
 * CLAUDE.md §G9.4 bans (found 2026-09-16 in the shipped turning-point reveal).
 * Moving the number out of prefix position into a phrase keeps the locator and
 * reads naturally: "move 12, knight to e5".
 */
export function spokenMoveLabel(label: string): string {
  const m = /^(\d+)(?:\.\.\.|…|\.)\s*(.+)$/.exec(label.trim());
  return m ? `move ${m[1]}, ${m[2]}` : label;
}

// ─── THE CRITICAL MOMENT, ASKED ─────────────────────────────────────────────
//
// 🔒 REVIEW ASKS AT THE BIGGEST SWING; THE MOMENT WORTH TEACHING IS THE BIGGEST
// CRITICALITY (David 2026-09-18: "I want the only question to come at the
// critical moment. That is where the teaching has most effect." → "This will
// also take place in review.").
//
// The question above is selected by SWING — what a move COST. Criticality is
// how much the CHOICE mattered, and the two come apart exactly where teaching
// is best: a student who FOUND the only move has a swing of ZERO, so the
// swing card can never ask about the most instructive position in the game. On
// the So–Carlsen draw (audit 2026-09-18) it fired not at all — "fewer than 2
// costed moments" on a GM draw full of real forks. That is CLAUDE.md's own
// importance doctrine, failure mode #1 (sharp-but-flat), living in the review
// question.
//
// SAME COMPUTER, DIFFERENT REGISTER. `criticalMoment` computes the count and
// the stake; Learn STATES them mid-decision and this ASKS them afterwards.
// Nothing about the chess differs — only whether the student is still choosing.
import {
  criticalMomentSpeaks, criticalMomentAsk, criticalMomentReveal, criticalMomentHeld,
  type CriticalMomentRead, type StakeId, type SpeakingCriticalMoment,
} from './criticalMoment';

export type { CriticalMomentRead, StakeId };

/**
 * 🔒 NEVER ASK A STUDENT TO FIND A MOVE THEY PLAYED (CLAUDE.md §G4.5.2). The
 * first cut of this asked "can you find it?" at every critical moment — and the
 * whole point of selecting by CRITICALITY rather than swing is that it reaches
 * the positions where the student FOUND the only move. Asking them to find it
 * again is §G4.5.2's exact defect: their own success handed back as a miss they
 * never made.
 *
 * So the register follows the board, not the card:
 *  • `credit` — their move held. STATE it. This is the app's first computed
 *    GREEN sentence at a critical moment, and it is better teaching than a
 *    quiz whose answer they already produced.
 *  • `ask` — their move did not hold and exactly ONE move did. Withhold and
 *    ask; the move is named only in the reveal, and the chips are the fan's own
 *    other lines (real engine moves from this board, never a made-up decoy).
 *  • `note` — their move did not hold and TWO did. STATED, not asked: a
 *    three-chip question with two right answers is not a question, and the
 *    teaching is in the reveal either way.
 *
 * The MOMENT is still selected by pure criticality; only its register differs.
 */
export type CriticalMomentRegister = 'credit' | 'ask' | 'note';

export interface CriticalMomentQuestion {
  register: CriticalMomentRegister;
  ply: number;
  /** The position the student FACED — the board the card sits on. */
  fenBefore: string;
  /** `ask` only: withholds the move, always (the honesty contract). Null on a
   *  `credit` / `note`, where there is nothing to ask. The card renders iff
   *  this is non-null. */
  question: string | null;
  /** `ask` only: the chips, in a ply-keyed deterministic order — the answer is
   *  never first. Empty otherwise. */
  choices: readonly string[];
  /** `credit`: spoken at the ply. `ask`: spoken only after they commit. */
  reveal: string;
  /** What they played in the real game. */
  playedSan: string;
  /** Did their real move hold? `register === 'credit'` iff this is true. */
  found: boolean;
  count: number;
  stake: StakeId;
  holdingSans: readonly string[];
  /** Best minus runner-up, mover-POV — the ranking key. */
  gapCp: number;
  /** The lines the reveal says ("Qf7+ didn't work: Kxf7 — …"), so the board
   *  can play what was just heard. */
  revealLines: ReadonlyArray<{ fen: string; sans: readonly string[] }>;
}

/**
 * Pick the game's one critical moment and phrase it as a question, or null when
 * no scanned ply resolved to a real count.
 *
 * SELECTION IS PURE CRITICALITY: one-move positions before two-move forks, then
 * the widest gap, then the earliest ply. Deliberately NOT re-ranked by whether
 * the student got it right — both outcomes teach, and preferring the misses
 * would rebuild the swing card under a new name.
 */
export function buildCriticalMomentQuestion(
  segments: ReadonlyArray<TurningPointSegmentLike>,
  reads: ReadonlyMap<number, CriticalMomentRead>,
  playerColor: 'white' | 'black',
  /** THE RECORD STEERS (COACH-PERSONA §6b, David 2026-12-17: "Review asks
   *  first about the game's biggest slip, of the kind the record shows most"):
   *  the boards of THIS game where the student slipped in the kind their record
   *  shows most (`reviewSteerBoards`). A candidate on one of them is asked
   *  first; inside the steered set, and with no steer, the criticality order
   *  below decides. Nothing about the record is said — it only chooses.
   *  REQUIRED, so a caller decides; `NO_STEER` = no record yet. */
  steer: ReadonlySet<string>,
): CriticalMomentQuestion | null {
  let best: { seg: TurningPointSegmentLike & { fenBefore: string }; read: SpeakingCriticalMoment; steered: boolean } | null = null;
  for (const seg of segments) {
    if (seg.playerColor !== playerColor) continue;   // only the student's own decisions
    if (!seg.fenBefore) continue;
    const fenBefore = seg.fenBefore;
    const read = reads.get(seg.ply) ?? null;
    if (!criticalMomentSpeaks(read)) continue;
    const here = { seg: { ...seg, fenBefore }, read, steered: steer.has(boardKey(fenBefore)) };
    if (!best) { best = here; continue; }
    const better = here.steered !== best.steered ? here.steered : read.count !== best.read.count
      ? read.count < best.read.count
      : read.gapCp !== best.read.gapCp
        ? read.gapCp > best.read.gapCp
        : seg.ply < best.seg.ply;
    if (better) best = here;
  }
  if (!best) return null;

  const { seg, read } = best;
  const named = criticalMomentReveal(read);
  if (!named) return null;   // no move to name → nothing honest to say
  const found = criticalMomentHeld(read, seg.san);
  const register: CriticalMomentRegister = found ? 'credit' : read.count === 1 ? 'ask' : 'note';
  const question = register === 'ask' ? criticalMomentAsk(read, seg.ply) : null;
  if (register === 'ask' && !question) return null;
  // THE CHIPS ARE THE ENGINE'S OWN LINES from this very position — the holding
  // move plus the fan's discards, and the move they actually played when the
  // fan did not already contain it. Rotated on the ply so the answer is not
  // always first, deterministically (never `Math.random`).
  const pool = register === 'ask'
    ? [...new Set([...read.holdingSans, ...read.discardedSans, seg.san])]
    : [];
  const shift = pool.length ? Math.abs(seg.ply) % pool.length : 0;
  const choices = [...pool.slice(shift), ...pool.slice(0, shift)];
  return {
    register,
    ply: seg.ply,
    fenBefore: seg.fenBefore,
    question,
    choices,
    // THE STUDENT IS THE SUBJECT OF THEIR OWN REVIEW. The credit names what
    // they did before it names the chess; the ask names what they played
    // without grading a move the engine never flagged.
    reveal: found
      ? `That was a critical moment. ${named} You found it over the board.`
      : `You played ${seg.san}. ${named}`,
    playedSan: seg.san,
    found,
    count: read.count,
    stake: read.stake,
    holdingSans: read.holdingSans,
    gapCp: read.gapCp,
    revealLines: [...(read.bestReason?.line ? [read.bestReason.line] : []), ...(read.discardedProofs ?? []).map((d) => d.line)],
  };
}

/** No record to steer by: pure criticality. */
export const NO_STEER: ReadonlySet<string> = new Set();

/** A board's identity for the steer: pieces, side, castling, en passant. */
export function boardKey(fen: string): string { return fen.split(' ').slice(0, 4).join(' '); }

/** One mistake row of the student's record, as the steer reads it. */
export interface SteerRow { tag: string; fen: string; sourceGameId?: string | null; setup?: true }

/** THE BOARDS REVIEW ASKS FIRST: this game's slips of the kind the record
 *  shows most. The kind is the row's tag, counted over the whole record (every
 *  game, set-up halves and 'other' left out — 'other' is no kind); a tie goes to
 *  the kind this game has (so the steer lands), then by name. Empty when the
 *  record is empty or this game holds no slip of that kind. */
export function reviewSteerBoards(record: readonly SteerRow[], gameId: string): ReadonlySet<string> {
  const counts = new Map<string, number>();
  for (const r of record) if (!r.setup && r.tag !== 'other') counts.set(r.tag, (counts.get(r.tag) ?? 0) + 1);
  const inGame = record.filter((r) => r.sourceGameId === gameId && !r.setup && r.tag !== 'other');
  const hasInGame = new Set(inGame.map((r) => r.tag));
  const top = [...counts.entries()].sort((a, b) => (b[1] - a[1]) || (Number(hasInGame.has(b[0])) - Number(hasInGame.has(a[0]))) || a[0].localeCompare(b[0]))[0]?.[0];
  if (!top) return NO_STEER;
  return new Set(inGame.filter((r) => r.tag === top).map((r) => boardKey(r.fen)));
}

/** Grade the student's pick against the moves that actually held. */
export function judgeCriticalMomentPick(q: CriticalMomentQuestion, pickedSan: string): boolean {
  return q.holdingSans.includes(pickedSan);
}
