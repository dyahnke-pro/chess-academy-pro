// The guard that stripping squares was not enough to replace.
//
// Caught on prod, move 4 of a live game (David 2026-08-08). The coach said:
//   "Doubled rooks on the open file x-ray the opposing rook behind a knight,
//    pinning that knight to the back rank."
// with every rook still on its starting square. The note names no SQUARE, so
// the geometry guard passed it, and `gradeNarrationText` keeps it too — that
// grader settles square-anchored claims, and this sentence has none.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { falseConfigurationClaim, configurationClaimsHold } from './configurationClaims';

/** The exact position from the prod run. */
const MOVE_4 = 'rnbqkb1r/pp1ppppp/5n2/8/3QP3/8/PPP2PPP/RNB1KBNR w KQkq - 1 4';
const THE_LIE = 'Doubled rooks on the open file x-ray the opposing rook behind a knight, pinning that knight to the back rank.';

describe('configuration claims', () => {
  it('THE REGRESSION: rejects the sentence that shipped', () => {
    expect(falseConfigurationClaim(THE_LIE, MOVE_4)).toBe('doubled rooks');
    expect(configurationClaimsHold(THE_LIE, MOVE_4)).toBe(false);
  });

  it('allows the same sentence when the board really has it', () => {
    // Rooks doubled on the d-file, no pawns on it.
    // Rooks on d1 AND d2 — same file. (The first draft used d1/e1, which is
    // two rooks on adjacent files, i.e. not doubled at all; the check was
    // right and the fixture was wrong.)
    const real = '4k3/8/8/8/8/8/PPPR1PPP/3R2K1 w - - 0 20';
    expect(falseConfigurationClaim('Doubled rooks on the open file are crushing.', real)).toBeNull();
  });

  it('judges only what it can settle — an unlisted claim is left alone', () => {
    // A guard that guesses is worse than one that admits its scope.
    expect(falseConfigurationClaim('The knight dreams of a beautiful future.', MOVE_4)).toBeNull();
  });

  it('catches each structural claim it advertises', () => {
    const start = new Chess().fen();
    // At the start there is no open file, no passer, no doubled/isolated pawn,
    // and the queens are still on.
    expect(falseConfigurationClaim('Seize the open file.', start)).toBe('open file');
    expect(falseConfigurationClaim('Push the passed pawn.', start)).toBe('passed pawn');
    expect(falseConfigurationClaim('Those doubled pawns are weak.', start)).toBe('doubled pawns');
    expect(falseConfigurationClaim('The isolated pawn is the target.', start)).toBe('isolated pawn');
    expect(falseConfigurationClaim('With queens off, the king walks up.', start)).toBe('queens off');
    // One queen stepping off a file is an instruction, not a claim of the trade.
    expect(falseConfigurationClaim('Before the d-file opens with the queens facing, step your queen off it — unless you want the trade.', start)).toBeNull();
    // …but the bishop pair IS there at the start, so that one passes.
    expect(falseConfigurationClaim('The bishop pair gives long-term pressure.', start)).toBeNull();
  });

  it('an unreadable board judges nothing rather than guessing', () => {
    expect(falseConfigurationClaim(THE_LIE, 'not a fen')).toBeNull();
  });
});

describe('a structure named as a goal or a principle is not a board claim (review door 2026-09-30)', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  it('goals and principles pass; present claims are still refused', async () => {
    const { falseConfigurationClaim } = await import('./configurationClaims');
    expect(falseConfigurationClaim('Here is what to build toward: a passed pawn on the c-file.', START)).toBeNull();
    expect(falseConfigurationClaim('Their plan is taking shape: a passed pawn on the d-file.', START)).toBeNull();
    expect(falseConfigurationClaim('Take the c-file — a rook needs an open file to reach their camp.', START)).toBeNull();
    expect(falseConfigurationClaim('Your passed pawn on d5 decides it.', START)).toBe('passed pawn');
    expect(falseConfigurationClaim('Your rook owns the open file.', START)).toBe('open file');
  });
  it('a push for a passed pawn is a push toward one, not a claim one stands (1671V8LrEwk#51)', async () => {
    const { falseConfigurationClaim } = await import('./configurationClaims');
    // their board after Qb5: four pawns against two on the queenside, no passer yet
    const QB5 = 'r4rk1/p1p2ppp/1p2bq2/nQ1p4/8/P1P2N2/5PPP/1R2RBK1 b - - 3 18';
    expect(falseConfigurationClaim('Your queenside majority, four pawns against two, is the plan. …c5 and then …d4 push for a passed pawn.', QB5)).toBeNull();
    expect(falseConfigurationClaim('After Qd1 …c5: your queenside majority, four pawns against two, is the plan. …d4 pushes for a passed pawn.', QB5)).toBeNull();
    // the control: a passer said to stand on this board is still refused
    expect(falseConfigurationClaim('Your passed pawn on d5 is the plan: push it.', QB5)).toBe('passed pawn');
  });
  it('a structure still to come is no claim about this board (the IQP before the c-pawn is taken)', () => {
    expect(falseConfigurationClaim('Once you take on c5, their pawn on d5 will stand alone — an isolated pawn that you can play against.', START)).toBeNull();
    expect(falseConfigurationClaim('Their isolated pawn on d5 is weak.', START)).toBe('isolated pawn');
  });
});
