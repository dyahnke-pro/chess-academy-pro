import { describe, expect, it } from 'vitest';
import { moveDifference } from './weighedMoves';

// ONE MOVE ANSWERS A THREAT THE OTHER IGNORES — the fifth thing that can
// separate two moves of the same worth, and his commonest alternative shape.
//
// Found by the Danya bench's dump (2026-12-02): of the 5 notes on his game
// where he teaches an alternative, FOUR said nothing on any surface. The four
// dimensions that existed — a piece kept guarded, a rook's file opened, pawns
// kept whole, a piece with more squares — cannot see this one, and the guarded
// arm excludes it by design: it skips the square a move comes FROM, and
// stepping the attacked piece off is exactly the answer.
describe('moveDifference — the move that answers a threat', () => {
  // His note 18. White's Qb3 hits b7 AND the undefended knight on d5 at once.
  // He plays …e6 (sacrificing b7) and says: "…Nb6 instead does two jobs:
  // guards b7 and steps the knight to safety."
  const NOTE18 = 'r2qkb1r/pp2pppp/2np4/3nP3/3P4/1Q1B1N2/PP3PPP/RNB1K2R b KQkq - 3 9';

  it('says his two jobs, in his own shape', () => {
    const d = moveDifference(NOTE18, 'e6', 'Nb6', 'your', { a: [], b: [] });
    expect(d?.kind).toBe('answers');
    expect(d?.favours).toBe('Nb6');
    expect(d?.text).toBe('…Nb6 does two jobs: it steps your knight off d5 and guards your pawn on b7, and …e6 leaves them hanging');
    // Both halves are board-true: the knight stands on d5 and the pawn on b7.
    expect(d?.squares).toEqual(expect.arrayContaining(['d5', 'b7']));
  });

  it('holds its form with no move named (Learn)', () => {
    const d = moveDifference(NOTE18, 'e6', 'Nb6', 'your', { a: [], b: [] });
    expect(d?.held).not.toMatch(/Nb6|e6/);
    expect(d?.held).toMatch(/does two jobs/);
  });

  // His note 24, where the answering move is a CHECK.
  const NOTE24 = 'r2qk2r/pQ3ppp/2n1p3/3np3/1b1P4/3B1P2/PP1B1P1P/RN2K2R b KQkq - 2 12';

  it('a check is NOT a guard — it is the time they do not have', () => {
    // 🔴 The first wording said "…Bxd2+ guards your knight on c6". It does not:
    // the must-defend read gives the opponent the move, so a check empties it
    // wholesale, and the knight is simply not takeable while they answer the
    // check. A false mechanism against the 100% accuracy bar.
    const d = moveDifference(NOTE24, 'O-O', 'Bxd2+', 'your', { a: [], b: [] });
    expect(d?.kind).toBe('answers');
    expect(d?.text).toMatch(/comes with check, so they have no time for your knight on c6/);
    expect(d?.text).not.toMatch(/guards your knight/);
  });

  it('says nothing when both moves answer the same threats', () => {
    // Two quiet moves on a board with nothing hanging: no answer separates
    // them, so this dimension stays silent rather than inventing a job.
    const QUIET = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const d = moveDifference(QUIET, 'e5', 'c5', 'your', { a: [], b: [] });
    expect(d?.kind).not.toBe('answers');
  });
});
