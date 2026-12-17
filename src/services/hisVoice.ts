// 🔴🔴 ONLY WHAT GETS US TO HIS VOICE SPEAKS — ONE TABLE, EVERY DOOR (David
// 2026-12-04: "You are also ok to silence all other spoken facts that do not
// get us to his voice" → "Remember the coach is unified. So any change to
// review need to be made to learn and all other surfaces").
//
// Read on his own positions beside our composer (12 notes of his
// Nimzowitsch-Larsen speedrun) and on the decision baseline's Review turns:
// his idea was usually already computed — "Why that square for their knight?
// On g4 it would leave their dark-squared bishop hanging" is his "the knight
// was forced to c4 because the bishop hung" — and came fourth or later, behind
// lines he never says move after move: "keep an eye on the opponent's X —
// that's their strongest try here" (12 of 12), "the plan from here: …" (12 of
// 12), "the position is sharp for them", the opening's statistics, the board's
// verdict, the picture's ledger. He says the move's job, the choice it answers
// (why this move or square and not that one), the consequence the board hides,
// and the habit.
//
// The key is the COMPUTER that made the fact, because every fact on every
// surface carries it (`CoachFact.computer`) — the composer's lessons and
// Review's thought, Review's own lines and the live reads (`coachDecider`),
// and Learn's turn (`learnTurnDoor`) all read this one table. A step or a
// source is too blunt: the board step holds both "Taking on b2 only looks
// tempting: the knight on c4 guards the bishop" (his choice) and "the plan
// from here" (not his), and one source carries both a fork in waiting and the
// engine's bare top move.
//
// REVIEW IS THE DEEP DIVE (David 2026-12-04: "Review is suppose to be a deep
// dive"), and so is his own: after the game he walks the opening from move one —
// every branch and why it fails, the theory lines played out, the parallel in
// another opening, his old game at the same position, the computer's
// improvement, the habit. So this table holds only what is NOISE on every
// surface; theory, concrete plans, verdicts with their reasons and counts all
// speak. How much a move says is the surface's: a lesson says one reason a move
// (`thoughtComposer`), Review every job.
//
// NOT IN THE TABLE, ON PURPOSE: the only-move moment ("only one move keeps
// you on top — slow down", `readCriticalMoment`) is Learn's locked moment and
// his own "here we really have to think"; the end of a line
// (`lineEndReads`) carries the mating net it ends in.
//
// HELD, NEVER DELETED: every computer still runs and still feeds the student's
// record; a held fact keeps its reason so a quiet move stays diagnosable.
// What the student ASKED — a chat question, a tapped read — is answered in
// full and does not read this table.

// 🔴 HIS IDEAS ARE DECIDED BY STRUCTURE, NEVER BY WORDS (David 2026-12-17:
// "fix the not Danya gate"). This REPLACES the claim-shape gate that stood
// here (a fact spoke only when its WORDS carried one of the shapes in
// `danya-idea-types.json`), deleted rather than annotated: any reworded
// sentence and every new computer went silent at every door — 83 door tests
// held their own positive controls as `not-his-idea`, and the persona's
// ladder, praise and process cue were held the same way. A fact now speaks
// when the COMPUTER that made it is one of his idea types (the computers the
// built fire rows carry, `danyaIdeas.HIS_COMPUTERS`, plus the computers built
// since from his tagged ideas, `BUILT_FROM_HIS_IDEAS`), when it is the
// persona's own job (`PERSONA_COMPUTERS`), or when a door upstream already
// decided it by this table (`DOOR_DECIDED`). Every door reads this one
// function — the composer's lessons and Review's thought, Review's own lines
// and the live reads (`coachDecider`), Learn's turn (`learnTurnDoor`) and the
// one voice door (`voiceService.speakInternal`, by the line's `computer`).
// What the student ASKED (a chat question, a tapped read) is answered in full
// and does not read it; the Openings tab keeps its own narration.
import { HIS_COMPUTERS, isHisIdeaText } from './danyaIdeas';

/** A line a door upstream already decided by this table, handed on whole
 *  (Review's composed thought, Learn's turn, the decider's walk). */
const DOOR_DECIDED: ReadonlySet<string> = new Set<string>(['moveThoughtFacts', 'learnTurnDoor', 'coachDecider', 'thoughtComposer']);

/** THE COMPUTERS BUILT FROM HIS TAGGED IDEAS SINCE THE FIRE-ROW TABLE WAS
 *  BUILT (bots B and C, 2026-12-17: each one is a note of his, by number).
 *  One row each; the next fire-row rebuild folds them into the table. */
export const BUILT_FROM_HIS_IDEAS: ReadonlySet<string> = new Set<string>([
  'actNow', 'onlyActiveMove', 'backingGone', 'altMoveRoads', 'cPawnShut', 'fileKeptOpen', 'forkDetour', 'forkDetours',
  'habitCues', 'kickWaits', 'lineTradeOff', 'noRookEntry', 'queenFirstStep', 'routePileOn', 'structureStats',
]);

/** THE PERSONA'S OWN LINES (docs/danya-build/COACH-PERSONA.md, David
 *  2026-12-17: "build it") — the coach's job on every surface, so they always
 *  speak: the mistake ladder and its rungs, the kind of mistake, the habit,
 *  the process praise, the process cue before the move, the focus's own lines,
 *  what the student tapped for, and Review asking first. */
export const PERSONA_COMPUTERS: ReadonlySet<string> = new Set<string>([
  'mistakeLadder', 'mistakeLesson', 'correctionHabit', 'methodBeat', 'processPraise', 'earnedPraise',
  'processCue', 'focusRunner', 'learnAsked', 'reviewQuestion',
]);

/** THE CORRECTION'S OWN COMPUTERS (COACH-PERSONA §4 rungs 0–1, on every
 *  surface): what their move did or threatens, and what the student's move
 *  allowed or let slip — the tactic standing, the mate, the loose piece, the
 *  cost with its line. The ladder's first rungs are these facts; holding them
 *  would leave a mistake uncorrected. */
export const CORRECTION_COMPUTERS: ReadonlySet<string> = new Set<string>([
  'errorWhy', 'computeMoveFacets', 'readTheirMove', 'detectTactics', 'detectNewThreat', 'detectHangingPieces',
  'detectImmediateTactics', 'detectForcedMatingSequence', 'mateLine', 'blunderCheck', 'mistakeTurnLine', 'backwardLook',
  'threatAnswer', 'provenThreatLine', 'learnFundamentalVerdict', 'renderFundamentalVerdict', 'liveMethodBeat',
]);

/** Is this one of his ideas (or the persona's own line), and so spoken?
 *  By the computer that made it. A line with no computer at all — one handed
 *  straight to the voice by a surface that names none (the puzzles, the
 *  trainers, `voiceService.speakInternal` without `computer`) — is the one
 *  place the words are read (`isHisIdeaText`). */
export function inHisVoice(f: { computer?: string | null; text?: string }): boolean {
  const c = f.computer;
  if (c) return DOOR_DECIDED.has(c) || PERSONA_COMPUTERS.has(c) || CORRECTION_COMPUTERS.has(c) || BUILT_FROM_HIS_IDEAS.has(c) || HIS_COMPUTERS.has(c);
  return isHisIdeaText(f.text ?? '');
}
