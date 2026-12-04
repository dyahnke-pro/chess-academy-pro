// "DEVELOPS INTO THE GAME" AND "DEVELOPMENT COMES FIRST" ARE ONE CLAIM
// (2026-12-04).
//
// 🔴 WHAT THIS CAUGHT. A lesson turn said development twice in one breath:
//
//   "You go Nc6, which develops into the game, fighting for the center on d4,
//    holding back the d-pawn and e-pawn. The plan from here: bring your other
//    knight and both bishops into the game, since development comes first.
//    Masters play it in 20% of the 597 games at that point."
//
// The move's own job and the board's plan are the same idea, and the student
// hears the rule restated at the moment they have just followed it. The
// development fundamental claims `phrase:develop` (`STOCK_PHRASE`); the plan's
// develop lever claimed NOTHING, so the say-once ledger could not see them as
// one. Joining the claim is the same fix an earlier session made for the
// outpost and `safe-route:<sq>` — one mechanism, no new special case.
//
// THE POSITIVE HALF MATTERS MORE THAN THE NEGATIVE ONE: a join is only right
// if the plan still speaks on a turn whose move developed nothing. Silencing
// the plan everywhere would pass the first test and delete the teaching.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { lessonThought } from './moveThoughtFacts';
import { newLessonVoice } from './reviewMoveBriefing';
import { captureContextsAlong } from './pvPlayback';

/** The turn the computed voice says for `line`'s last move, from the student's
 *  seat, with a fresh lesson memory.
 *
 *  ⚠️ `poolDepth: true` IS LOAD-BEARING. The first cut of this test passed
 *  `false` and was VACUOUS — both halves behaved identically with the fix and
 *  without it, because the plan is pooled only at depth. A guard that cannot
 *  fail on the old code proves nothing; checked by reverting the one-line
 *  claim and watching the first test go red. */
function turn(line: string[]): string {
  const fens: string[] = [new Chess().fen()];
  const c = new Chess();
  for (const s of line) { c.move(s); fens.push(c.fen()); }
  const runs = captureContextsAlong(new Chess().fen(), line);
  const n = line.length;
  return lessonThought({
    namesPlayedMove: true, poolDepth: true, theory: true, story: true,
    fenBefore: fens[n - 1], san: line[n - 1], prev: runs[n - 1], moverIsStudent: true,
    line: null, history: line.slice(0, n - 1),
    theirLast: n >= 2 ? { fenBefore: fens[n - 2], san: line[n - 2] } : null, reads: null, costCp: null,
  }, newLessonVoice(), null);
}

const DEVELOP_RULE = /development comes first/;
const DEVELOP_JOB = /develops? (?:the \w+ )?into the game/;

describe('development is said once a turn', () => {
  /** 🔴 THE REGRESSION. Fails on the code before the claim join: the turn
   *  carried both the move's "develops into the game" and the plan's "since
   *  development comes first". */
  it('a developing move does not also get told that development comes first', () => {
    const said = turn(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(said).toMatch(DEVELOP_JOB);
    expect(said).not.toMatch(DEVELOP_RULE);
  });

  /** THE POSITIVE CONTROL — without it the join could be a blanket silence.
   *  A pawn move in the opening develops nothing, so the plan is the teaching
   *  and still speaks. */
  it('a move that develops nothing still hears the plan', () => {
    const said = turn(['e4', 'e5', 'd4']);
    expect(said).not.toMatch(DEVELOP_JOB);
    expect(said).toMatch(DEVELOP_RULE);
  });
});
