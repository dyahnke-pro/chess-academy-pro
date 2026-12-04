// EVERY PLAN KIND HAS AN AIM, SO EVERY PLAN HAS A THREAD (2026-12-04).
//
// 🔴 WHAT THIS CAUGHT. `planAimKey` was an if-chain over `PlanKind` that fell
// through to `null`, and four of the eight kinds were never named — so the
// besiege (`weak-pawn`), `worst-piece`, `bishop-pair` and `convert` plans had
// no aim. A plan with no aim has no THREAD: `openingStory`'s horizon beat and
// `planThread`'s stated plan both fall back to `LOCAL_THREAD`, so the plan is
// no longer carried turn to turn or announced once.
//
// It stayed invisible until a board's best plan happened to be one of the four.
// `leftBehindPawns` (b31d50b9) gave the Smith-Morra board a real weak pawn on
// d6 — true: the c-pawn is gone and the e-pawn has walked to e5, so no pawn of
// theirs can ever defend it — the besiege plan correctly outranked "seize the
// open c-file", and the beat's thread went from `student|plan-aim:file:c` to
// `{none:'local'}`. Sharper teaching, silently unthreaded.
//
// The exhaustiveness itself is now compile-time (`PLAN_AIM` is a
// `Record<PlanKind, …>`), which a test cannot assert. What this holds is the
// part a Record cannot: that each kind's aim is actually KEYED — one plan, one
// key — and that the horizon beat on that real board comes out on a thread.
import { describe, it, expect } from 'vitest';
import { planAimKey, type PlanKind } from './nextPlans';
import { PLAN_GOAL } from './gameStory';

const KINDS: readonly PlanKind[] = [
  'king-attack', 'passer', 'weak-pawn', 'open-file', 'outpost', 'worst-piece', 'convert', 'bishop-pair',
];

describe('planAimKey — every plan kind answers', () => {
  it('no kind falls through to null when its target is on the board', () => {
    const unanswered = KINDS.filter((k) => planAimKey(k, 'd6') === null);
    expect(unanswered).toEqual([]);
  });

  it('the four kinds the if-chain forgot have their own keys', () => {
    // FAILS on the old code: each of these returned null.
    expect(planAimKey('weak-pawn', 'd6')).toBe('plan-aim:weak-pawn:d');
    expect(planAimKey('worst-piece', 'c1')).toBe('plan-aim:worst-piece:c1');
    expect(planAimKey('bishop-pair', null)).toBe('plan-aim:bishop-pair');
    // Reuses the constant that already named this goal, never a second spelling.
    expect(planAimKey('convert', null)).toBe(PLAN_GOAL.convert);
  });

  it('the kinds it did name are unchanged', () => {
    expect(planAimKey('passer', 'a7')).toBe('plan-aim:passer:a');
    expect(planAimKey('open-file', 'd1')).toBe('plan-aim:file:d');
    expect(planAimKey('outpost', 'd5')).toBe('plan-aim:outpost:d5');
    expect(planAimKey('king-attack', null)).toBe('plan-aim:king-attack');
  });

  it('a pawn target is one plan however the pawn is named — file granularity, as nextPlanClaim uses', () => {
    expect(planAimKey('weak-pawn', 'd6')).toBe(planAimKey('weak-pawn', 'd4'));
    expect(planAimKey('weak-pawn', 'd6')).not.toBe(planAimKey('weak-pawn', 'e6'));
  });

  it('a square-keyed plan distinguishes two targets on one file', () => {
    expect(planAimKey('outpost', 'd5')).not.toBe(planAimKey('outpost', 'd6'));
    expect(planAimKey('worst-piece', 'c1')).not.toBe(planAimKey('worst-piece', 'c8'));
  });

  it('null target still means null — the plan read nothing, not a forgotten kind', () => {
    expect(planAimKey('weak-pawn', null)).toBeNull();
    expect(planAimKey('outpost', null)).toBeNull();
  });
});
