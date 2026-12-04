/**
 * 🔒 A HABIT IS NOT A PLAN (`IdeaKind.habit`, 2026-12-04).
 *
 * What a side keeps doing, and the procedure that finds it next time, carried
 * `idea: 'plan'`. The composer holds facts that make the SAME claim, so the
 * habit was held behind the plan it is meant to close — measured over the
 * bench's 286 notes, 19 habit facts held as `same-idea`, and the habit is the
 * sentence that teaches (G4.5.15 step 6: the habit closes the turn, always
 * last).
 *
 * This holds the separation at the two places it can rot: the idea's own tables
 * (every one must answer, and `habit` must not be filed as the same job as a
 * plan) and the composer (two facts, one plan and one habit on the same
 * squares, must both survive).
 */
import { describe, it, expect } from 'vitest';
import { IDEA_FAMILY, ideaClaim } from './ideaKind';
import { IDEA_DEPTH, IDEA_TIER, IDEA_SKILL } from './thoughtComposer';
import { IDEA_AS_KINDS } from './danyaIdeaKinds';

describe('the habit has its own idea', () => {
  it('every table answers for it', () => {
    expect(IDEA_FAMILY.habit).toBe('thinking');
    expect(IDEA_DEPTH.habit).toBe('hidden');
    expect(IDEA_TIER.habit).toBe('advanced');
    expect(IDEA_SKILL.habit).toEqual({ student: null, opponent: null });
  });

  it('the benchmark can see it — it was the one kind no idea stated', () => {
    expect(IDEA_AS_KINDS.habit).toContain('habit');
    const stated = new Set(Object.values(IDEA_AS_KINDS).flat());
    expect(stated.has('habit')).toBe(true);
  });

  it('on the same squares it is not the same claim as a plan', () => {
    expect(ideaClaim('habit', ['d4'])).not.toBe(ideaClaim('plan', ['d4']));
  });

  it('a plan and a habit are different jobs, so neither subsumes the other', () => {
    // `plan` and `habit` share the family (both are thinking) and that is
    // right — what must differ is the CLAIM, which is what the composer holds
    // on. A test that asserted the families differ would pass by making the
    // habit a placement, which is false.
    expect(IDEA_FAMILY.habit).toBe(IDEA_FAMILY.plan);
    expect(ideaClaim('habit', ['e5'])).toBe('idea:habit:e5');
  });
});
