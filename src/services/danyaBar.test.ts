// 🔴🔴 ONLY THE IDEAS HE WOULD SAY ARE HANDED TO THE VOICE (David 2026-12-04:
// "all board facts are getting through and marked as important. We need to mark
// Danya's ideas as important and leave the rest out from being sent to the
// composer. We don't delete the computers, we just don't send the facts to be
// spoken").
//
// The bar SHIPS AT 0 — the gate is live and bars nothing — because held out on
// 234 of his notes every cut measured so far costs about a point of his
// teaching per 0.15 facts removed, and Review is the deep dive. So these cases
// drive the real handover at an explicit bar: under test is the MECHANISM (the
// fitted score, the three exemptions, the named hold), plus the shipped bar
// being 0 on purpose.
//
// Each FAILS on the pre-bar composer, whose rule was "EVERY VERIFIED FIND IS
// SAID … No floor, no bar": there was no score, no handover and no hold reason.
import { describe, it, expect } from 'vitest';
import { costStakes, NO_STAKES } from './factStakes';
import { handedToVoice, hisIdea, hisValue, type ThoughtFact } from './thoughtComposer';
import { aThoughtFact, realThoughtFacts } from '../test/thoughtFactFixture';
import danyaPrior from '../data/danya-idea-prior.json';

/** Above every fitted cell rate, so the gate bars whatever is not exempt. */
const SHUT = 1.1;
/** A structure read: 4.5% of his teaching, 10.6% of what we said. */
const structure = (over: Partial<Parameters<typeof aThoughtFact>[0]> = {}): ThoughtFact => aThoughtFact({
  idea: 'structure', step: 'board', stakes: NO_STAKES.unmeasured,
  text: 'Your pawns face theirs on the queenside.', ...over,
});

describe('the bar between the decider and the composer', () => {
  it('ships at 0, so the gate is live and bars nothing', () => {
    // Raising it is a behaviour decision with a measured cost, not a default.
    expect(danyaPrior.gate.bar).toBe(0);
    expect(handedToVoice(realThoughtFacts()).held).toEqual([]);
  });

  it('scores a fact by his FITTED cover rate, not by its family', () => {
    // The family prior beside it separates at AUC 0.479 — worse than a coin
    // flip — so the bar must not read it. Every score is a probability.
    const v = hisValue(structure());
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(1);
    expect(v).not.toBe(danyaPrior.ideaPrior.structure);
  });

  it('holds what it bars, names why, and keeps the computer — nothing deleted', () => {
    const { facts, held } = handedToVoice([structure()], SHUT);
    expect(facts).toEqual([]);
    expect(held.map((h) => h.why)).toEqual(['not-his-idea']);
    // The turn stays diagnosable: the computer that produced it is still named.
    expect(held[0]?.fact.computer).toBe(structure().computer);
  });

  it("is a BAR, not a family ban: the move's top-staked fact always clears", () => {
    // `stakes` is a per-MOVE number — on 69% of his notes every staked fact
    // carries the identical value — so the exemption is the move's OWN top
    // fact, never every fact that shares the move's swing.
    const big = structure({ text: 'the big one', stakes: costStakes(300) ?? NO_STAKES.unmeasured });
    const small = structure({ text: 'along for the ride', stakes: costStakes(120) ?? NO_STAKES.unmeasured });
    const { facts } = handedToVoice([big, small], SHUT);
    expect(facts.map((f) => f.text)).toEqual(['the big one']);
  });

  it('never bars the opening name or a danger', () => {
    // His instruction, verbatim (2026-12-03): "Plz keep naming the opening".
    expect(hisIdea(structure({ idea: 'order', step: 'name' }), 0, SHUT)).toBe(true);
    expect(hisIdea(structure({ step: 'danger' }), 0, SHUT)).toBe(true);
  });

  it('bars the habit step too, where a plan is wearing it', () => {
    // Ours was holding 31 plans and one habit; a plan in the habit's step is
    // exactly what the bar is for, so the closer gets no exemption.
    expect(hisIdea(structure({ idea: 'plan', step: 'habit' }), 0, SHUT)).toBe(false);
  });
});
