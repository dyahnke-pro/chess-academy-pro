/** REVIEW'S WALK TEACHES THE OPENING (CLAUDE.md, David 2026-11-12: "Review: It
 *  should describe the opening, the plans, the theory, the why behind move
 *  order…"). The walk reads `openingStory` itself (`coachFeatureService` ~2567)
 *  and names the line once a game, early, with what it teaches.
 *
 *  🔴 WHY THIS EXISTS. The Danya bench read `theory` 0/4, 0/2, 0/2 — zero of
 *  eight across three Sicilian speedruns — and the obvious readings were both
 *  wrong: it is not `writerRegister.review.story` (that flag gates only the
 *  `moveThoughtFacts` path, and flipping it changed nothing), and it is not
 *  `storyTheory` (`theory: false` drops the statistics clauses; "what the
 *  opening IS still speaks"). The walk names it on plies 5-6 and his theory
 *  notes sit on plies 7-13, so the bench — which keeps only the note's own
 *  segment — scored a said claim as never said. This test pins the behaviour
 *  that measurement missed, so the next reading of a 0 starts from a known
 *  answer instead of a flag hunt.
 *
 *  It also pins the trap that made the first probe vacuous: `identityFor` is
 *  backed by a LAZILY FETCHED map, so under node it answers null for every
 *  name unless `setOpeningIdentity` is called — a caller that forgets reads
 *  "the app knows no openings". */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { buildReviewSegmentsForTests, type ReviewMoveInput } from './coachFeatureService';
import { setOpeningIdentity, identityFor } from './openingIdentity';

/** 1.e4 c5 2.d4 cxd4 3.c3 Nf6 — the Smith-Morra Declined of his first
 *  speedrun, the board the bench's theory notes sit on. */
const LINE = ['e4', 'c5', 'd4', 'cxd4', 'c3', 'Nf6', 'e5', 'Nd5'];

function walk(): string {
  const board = new Chess();
  const inputs: ReviewMoveInput[] = LINE.map((san, k) => {
    const mv = board.move(san);
    return { ply: k + 1, san: mv.san, isCoachMove: false, classification: null, evaluation: null, preMoveEval: null, bestMove: null, fenAfter: board.fen() };
  });
  return buildReviewSegmentsForTests(inputs, 'black', null, true, 1500)
    .map((s) => s.narration ?? '').join(' ');
}

describe('Review teaches the opening', () => {
  beforeAll(() => {
    setOpeningIdentity(JSON.parse(readFileSync('public/data/opening-identity.json', 'utf8')));
  });

  it('the identity map answers once loaded — and is null without it', () => {
    expect(identityFor('Sicilian Defense')).not.toBeNull();
    setOpeningIdentity(null);
    expect(identityFor('Sicilian Defense')).toBeNull();
    setOpeningIdentity(JSON.parse(readFileSync('public/data/opening-identity.json', 'utf8')));
  });

  it('names the line and says what it teaches, inside the opening', () => {
    const said = walk();
    expect(said).toMatch(/Sicilian Defense/);
    // NOT A BARE NAME: the locked rule is that a name with nothing to teach is
    // description. The Smith-Morra's identity is the offered pawn.
    expect(said).toMatch(/offers a pawn|a pawn down|pawn for/i);
  });
});
