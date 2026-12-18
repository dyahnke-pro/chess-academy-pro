// kidRecord — the kid ladder's ONE writer to the student record
// (PLAN-KIDS-PERSONA; kids non-negotiable 10: kid mode reads and writes the
// student record for its OWN profile only, and nothing else of the coach's
// state). Every row is the child's profile's, never the active or the main
// one, so a parent's misses never shape the child's lessons or the reverse.
// The same hold-rate maths reads it (`holdRate` over capability evidence).
import { Chess, type Square } from 'chess.js';
import { recordLaneEvidence } from './capabilityEvidence';
import { KID_PROFILE_ID } from './recordProfile';
import { KID_HABIT_TAG, kidHabitFor, kidLadderOutcome } from './kidLadder';

/** How live a kid puzzle's question is: the board posed it by construction (a
 *  puzzle is a question), so it clears the green bar the way an asked
 *  question does in the main coach. */
const KID_POSED_IMPORTANCE = 100;

export function recordKidPuzzle(p: {
  fen: string;
  solve: { from: string; to: string; promotion?: string };
  solved: boolean;
  misses: number;
  showedMe: boolean;
}): Promise<boolean> {
  const habit = kidHabitFor(p.fen, p.solve);
  if (!habit) return Promise.resolve(false);
  const { outcome, prompted } = kidLadderOutcome(p);
  const seat = p.fen.split(' ')[1] === 'w' ? 'white' : 'black';
  let san: string;
  try {
    san = new Chess(p.fen).move({ from: p.solve.from as Square, to: p.solve.to as Square, promotion: p.solve.promotion }).san;
  } catch { return Promise.resolve(false); }
  return recordLaneEvidence({
    profileId: KID_PROFILE_ID, lane: 'ladder', studentSeat: seat, tag: KID_HABIT_TAG[habit],
    outcome, fen: p.fen, playedSan: san, posedImportance: KID_POSED_IMPORTANCE,
    origin: 'puzzle', prompted,
  });
}
