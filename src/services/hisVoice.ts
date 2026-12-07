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

/** The computers whose lines are not his voice, each with why. */
export const NOT_HIS_VOICE: Readonly<Record<string, string>> = {
  // The engine's top move for them with no reason — "keep an eye on X, their
  // strongest try". He says what they WANT and why, never the bare move.
  buildOpponentIntent: 'the engine top move with no reason',
  // "The plan from here: bring your other knight and both bishops into the
  // game" on every move. A CONCRETE plan with its moves and target ("your plan
  // is to kick their knight off e3: d5, then d4") is his, and speaks.
  boardPlanFacts: 'a generic plan said on every move',
  // NOT the picture's plan line ("So the quiet …O-O instead", "So first …d5"):
  // on the hand-labelled gold set (data/danya-gold, 2026-12-06) it carried his
  // idea in 3 of the 9 notes it was read on — above every computer's average
  // — so it speaks. The ledger it rides with is held by Learn's shape table.
  // Where a piece came from: history, not why.
  itineraryAt: 'where a piece came from',
};

/** Does this fact speak in his voice? The opening's NAME always does ("Plz
 *  keep naming the opening"), and so does what is attacked on the board right
 *  now (the danger step). */
export function inHisVoice(f: { computer: string; step?: string }): boolean {
  if (f.step === 'name' || f.step === 'danger') return true;
  return !(f.computer in NOT_HIS_VOICE);
}
