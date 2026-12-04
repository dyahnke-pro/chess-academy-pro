/**
 * 🔒 EVERY STEP THE REVIEW WALK REFUSES NAMES AN OWNER, AND THE OWNER IS REAL
 * (David 2026-12-04: "Remember coach is unified. So follow the rules and
 * current build structure. Make sure any other recent work followed the same").
 *
 * Review reads the one shared pool (`moveThoughtFacts`) and takes only part of
 * it. That is allowed — Review has producers a lesson does not — but it was
 * decided by an inline `.filter(...)` in `coachFeatureService` whose comments
 * ASSERTED the duplication ("Review says them through its own facets") with
 * nothing holding the claim. The 286-note bench then measured `theory` at 0 in
 * Review's own facet inventory against 12 of 18 on Learn: the claim was false
 * for the walk the student actually reads, and no test could see it.
 *
 * So the rule moved into the one surface table (`REVIEW_STEP_OWNER`) and this
 * gate holds it:
 *   1. every `ThoughtStep` answers (a `Record`, so a new step cannot compile
 *      until someone decides) — and `facets` is a CLAIM, checked below;
 *   2. a step owned by `facets` has at least one fact kind that Review's own
 *      facets can carry, read from the ONE group table (`FACT_GROUP` →
 *      `stepOf`). A step with no such kind has no producer, so the claim is
 *      empty and the step belongs back on the walk;
 *   3. the walk still takes the steps the deep dive is made of, and still
 *      refuses what another surface owns — the two halves that stop this gate
 *      passing by handing Review everything or nothing.
 */
import { describe, it, expect } from 'vitest';
import { REVIEW_STEP_OWNER, REVIEW_POOL_REFUSES, REVIEW_POOL_SOURCES, reviewPoolAdmits } from '../services/writerRegister';
import { FACT_GROUP, stepOf, type CoachFactKind } from '../services/coachFact';
import { THOUGHT_ORDER, type ThoughtStep } from '../services/thoughtComposer';

const STEPS = Object.keys(THOUGHT_ORDER) as ThoughtStep[];
const KINDS = Object.keys(FACT_GROUP) as CoachFactKind[];

describe('the Review walk’s share of the one pool is declared, and its owners are real', () => {
  it('every step answers', () => {
    expect(Object.keys(REVIEW_STEP_OWNER).sort()).toEqual([...STEPS].sort());
  });

  it('a step owned by Review’s own facets has a fact kind that can carry it', () => {
    const unbacked: string[] = [];
    for (const step of STEPS) {
      if (REVIEW_STEP_OWNER[step] !== 'facets') continue;
      // Either seat: a facet about the opponent's move sits on `theirs`.
      const carried = KINDS.some((k) => stepOf(k, 'student') === step || stepOf(k, 'opponent') === step);
      if (!carried) unbacked.push(step);
    }
    expect(unbacked, `${unbacked.join(', ')}: Review refuses the step and names its own facets as the owner, but no fact kind maps to it — give the step back to the walk (REVIEW_STEP_OWNER) or name the producer that says it`).toEqual([]);
  });

  it('the deep dive’s own steps stay on the walk', () => {
    // The move's jobs both seats, and the move order no Review producer says.
    for (const step of ['yours', 'theirs', 'notYet'] as ThoughtStep[]) expect(REVIEW_STEP_OWNER[step]).toBe('walk');
    expect(reviewPoolAdmits({ step: 'yours', source: 'moveJob' })).toBe(true);
    expect(reviewPoolAdmits({ step: 'theirs', source: 'boardTeacher' })).toBe(true);
    expect(reviewPoolAdmits({ step: 'notYet', source: 'notYet' })).toBe(true);
  });

  it('what another surface owns is still refused, by source and by kind', () => {
    expect(reviewPoolAdmits({ step: 'yours', source: 'pieceRoute' })).toBe(false);
    expect(reviewPoolAdmits({ step: 'yours', source: 'teachingMove' })).toBe(false);
    expect(reviewPoolAdmits({ step: 'yours', source: 'openingStory', kind: 'book-score' })).toBe(false);
    // A board fact is Review's facets' — except the structure's fighting line
    // and the picture's conclusions, which ride on whatever step they sit on.
    expect(reviewPoolAdmits({ step: 'board', source: 'briefing' })).toBe(false);
    expect(reviewPoolAdmits({ step: 'board', source: 'structureLines' })).toBe(true);
    expect(reviewPoolAdmits({ step: 'verdict', source: 'picture' })).toBe(true);
  });

  it('the refusal lists are not empty — a gate that refuses nothing proves nothing', () => {
    expect(REVIEW_POOL_REFUSES.size).toBeGreaterThan(0);
    expect(REVIEW_POOL_SOURCES.size).toBeGreaterThan(0);
  });
});
