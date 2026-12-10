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

// 🔴 ONLY HIS IDEAS ARE SPOKEN (David 2026-12-09 22:48: "I only want Danya's
// ideas spoken. The other facts/computers are only there to help compute what
// he would say") — this REPLACES the noise table that stood here
// (`NOT_HIS_VOICE`: three computers held, everything else spoken) and its
// exemptions (the opening's name, the danger step), deleted rather than
// annotated: a fact speaks only when its computer and claim shape are one of
// his built ideas (`danyaIdeas.isHisIdea`, the one table built from the fire
// rows). Every door reads this one function — the composer's lessons and
// Review's thought, Review's own lines and the live reads (`coachDecider`) and
// Learn's turn (`learnTurnDoor`) — so a new narrating surface is gated by
// default. What the student ASKED (a chat question, a tapped read) is answered
// in full and does not read it (David 22:50); the Openings tab keeps its own
// narration (22:52) and never reaches these doors.
import { isHisIdeaText } from './danyaIdeas';

/** The composed thought, handed on as one line (Review's `moveThoughtFacts`
 *  facet), was gated fact by fact before it was composed. */
const ALREADY_GATED = new Set<string>(['moveThoughtFacts']);

/** Is this one of his ideas, and so spoken? */
export function inHisVoice(f: { computer: string; text: string }): boolean {
  // HIS IDEA IS ITS CLAIM SHAPE, WHICHEVER COMPUTER VOICES IT: two computers
  // can word one idea (readTrade and tradeJudgement both say "trades pieces
  // while you're ahead"); the say-once keeps one of them, and the gate must
  // not then hold the survivor for not being the computer the row named
  // (OE2pJpVVzYw#72, b3).
  return ALREADY_GATED.has(f.computer) || isHisIdeaText(f.text);
}
