// ONE CRITICALITY: THE READER DECIDES WHETHER A POSITION IS SHARP (2026-12-04).
//
// 🔴 WHAT THIS CAUGHT. The `criticalMoment` registry read answered the
// opponent's side as `opponentOnlyMoveStatement(read) ?? (critical ? 'This is
// where the opponent has to find something — the position is sharp for them.'
// : null)`. The second arm fires exactly when `readCriticalMoment` returns
// NULL — its own reader found nothing critical — and asserts the position is
// sharp anyway, on a caller's boolean. The boolean carried no information: of
// its only two callers the move's fact pool hardcoded `critical: true` and the
// board bundle hardcoded false, so the sentence spoke on every opponent ply
// the reader declined and nowhere else.
//
// Measured over four model games before the fix: `readCriticalMoment` produced
// 48 facts and 48 of them carried no why of any kind (the repo's own `isWhy`),
// every one of them this fallback — the largest single block of unjustified
// facts in the whole pool. A claim its own computer refuses is not a thin
// proof, it is a false claim.
//
// It was the same defect twice: `opponentOnlyMoveStatement`'s own comment
// records `positionFacts` saying "only one move keeps them in it" off the
// importance tier (2026-10-20), a second counter of the claim with a
// hard-coded stake. That fix never reached this fallback.
//
// The parameter is gone, so a caller cannot express the wrong thing any more —
// which is why the first assertion here is a TYPE-level one about the context.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { readBoardAll, type BoardContexts } from './boardComputers';
import { readCriticalMoment } from './criticalMoment';
import { moveThoughtFacts } from './moveThoughtFacts';
import { writerFor } from './writerRegister';
import { captureContextsAlong } from './pvPlayback';
import type { AnalysisLine } from '../types';

const L = (moves: string[], evaluation: number, rank: number): AnalysisLine =>
  ({ rank, evaluation, moves, mate: null, depth: 16 } as unknown as AnalysisLine);

/** A quiet opening board with a FLAT fan: several moves inside tolerance, so
 *  `readCriticalMoment` has nothing to count and declines. This is the board
 *  the deleted fallback called sharp. */
const QUIET = 'rnbqkb1r/pp2pppp/2p2n2/3p4/2PP4/2N2N2/PP2PPPP/R1BQKB1R w KQkq - 2 5';
const FLAT = [L(['c4d5'], 24, 1), L(['e2e3'], 20, 2), L(['c1g5'], 18, 3)];

describe('one criticality — the reader, never a caller flag', () => {
  it('declines the board the fallback used to call sharp', () => {
    expect(new Chess(QUIET).moves().length).toBeGreaterThan(20);
    // The computer itself: nothing to count on a flat fan.
    const read = readCriticalMoment({ topLines: FLAT as never, moverColor: 'w' });
    const speaks = !!read && read.resolved && read.stake != null && (read.count === 1 || read.count === 2);
    expect(speaks).toBe(false);
  });

  /** 🔴 THE REGRESSION, AND IT HAS TO RUN THROUGH THE POOL. Asserting on
   *  `readBoardAll` alone cannot catch this: the old code needed
   *  `critical: true` to misbehave, a context omitting it left the flag
   *  undefined, and the fallback stayed silent — so a registry-level test
   *  passed on the broken build. The only caller that set the flag was the
   *  move's own fact pool, which hardcoded it true, so the pool is where the
   *  claim actually reached the student and the only place the fix is
   *  provable. Fails on the code before it with "the position is sharp for
   *  them" on a board whose fan is flat. */
  it('never calls a flat-fan board sharp through the move\'s fact pool', () => {
    const w = writerFor('review');
    const facts = moveThoughtFacts({
      moveReads: w.moveReads, plainThreatsSeen: false, phrases: null, story: false,
      poolDepth: w.poolDepth, theory: true, tense: w.tense, namesPlayedMove: w.namesPlayedMove,
      // The OPPONENT's move, so the read takes its opponent branch.
      fenBefore: QUIET, san: 'cxd5', prev: captureContextsAlong(QUIET, ['cxd5'])[0], moverIsStudent: false,
      line: null, history: ['d4', 'd5', 'c4', 'c6', 'Nc3', 'Nf6', 'Nf3'],
      theirLast: null,
      reads: { before: FLAT, after: [L(['c6d5'], 20, 1)], passBefore: [], passAfter: [] },
      costCp: 0,
    });
    const sharp = facts.filter((f) => /position is sharp for them|has to find something/i.test(f.text));
    expect(sharp.map((f) => f.text)).toEqual([]);
    // Non-vacuous: the pool really did run and produce facts on this board.
    expect(facts.length).toBeGreaterThan(0);
  });

  /** And it is not vacuous: the student side of the same board is silent too,
   *  for the same computed reason, so the first test cannot pass by the read
   *  being broken outright. */
  it('is silent on the student side of the same flat fan', () => {
    const facts = readBoardAll('criticalMoment', {
      fen: QUIET, topLines: FLAT as never, mover: 'w', studentToMove: true,
      ply: 9, anchor: { san: 'c6', fenBefore: QUIET },
    });
    expect(facts).toEqual([]);
  });

  /** THE FLAG CANNOT COME BACK. `critical` is off the context type, so a
   *  caller that passes it does not compile — the wrong thing is not merely
   *  watched for, it is unsayable. A type-level check, since a runtime one
   *  cannot see a property that no longer exists. */
  it('has no `critical` field on its context for a caller to set', () => {
    type Ctx = BoardContexts['criticalMoment'];
    // @ts-expect-error — `critical` was removed with the fallback it fed.
    const bad: Ctx = { fen: QUIET, topLines: FLAT as never, mover: 'w', studentToMove: false, ply: 9, anchor: null, critical: true };
    expect(bad.fen).toBe(QUIET);
  });
});
