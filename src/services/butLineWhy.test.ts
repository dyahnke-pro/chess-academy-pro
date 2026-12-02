import { describe, expect, it } from 'vitest';
import { renderButLine, renderPictureVerdict } from './teachingSentence';

// 🔒 A TRY IS NEVER NAMED WITHOUT ITS WHY (review walk of David's own speedrun
// game, 2026-12-02). The verdict's "but" took names alone and promised in a
// comment that each try's own line was "said right after" — a convention, and
// the walk found it broken: "…Qa5+ fails." on ply 18 and "…Nxe3 fails." on
// ply 20, with no line following, because the tries' own facts are separate
// and the decider is free to drop them. A move named and then dismissed
// teaches nothing.
//
// After: "…Qa5+ looks natural, but Nc3 meets it. It wins nothing: the trades
// leave the material level, and it gives back part of your edge."
const WHY = '…Nxe3 is tempting, but fxe3 takes the sting out of it. It wins nothing';

describe('the verdict never names a try without its why', () => {
  it('one try speaks its own refuting sentence, not its name', () => {
    const r = renderButLine([{ name: '…Nxe3', why: WHY }], null, 3);
    expect(r.text).toContain('fxe3 takes the sting out of it');
    expect(r.text).not.toBe('…Nxe3 fails.');
    expect(r.saidWhy).toBe(true);
  });

  it('a try with no why in hand still gets the bare form — honest, not invented', () => {
    const r = renderButLine([{ name: '…Nxe3', why: null }], null, 3);
    expect(r.text).toBe('…Nxe3 fails.');
    expect(r.saidWhy).toBe(false);
  });

  it('a GROUP keeps its summary alone — four refutations in one breath is the cap failure', () => {
    const tries = ['c4', 'Qc5', 'Qe5', 'Qb4'].map((name) => ({ name, why: `${name} to hit the pawn on b5 directly runs into …Qd7. The queen heads for d2.` }));
    const r = renderButLine(tries, null, 3);
    expect(r.text).toBe('c4, Qc5, Qe5 and Qb4 all fail.');
    expect(r.saidWhy).toBe(false);
    expect(r.text.split(' ').length).toBeLessThan(12);
  });

  it('the verdict carries the flag out, so the try fact knows whether to repeat', () => {
    const one = renderPictureVerdict({ kind: 'hard-to-finish', step: 2, mine: true, works: null, butTries: [{ name: '…Nxe3', why: WHY }], oneTarget: null, noCounterplay: false, stem: 1 });
    expect(one.saidTryWhy).toBe(true);
    expect(one.text).toContain('takes the sting out of it');
    const many = renderPictureVerdict({ kind: 'hard-to-finish', step: 2, mine: true, works: null, butTries: [{ name: 'c4', why: 'x' }, { name: 'Qc5', why: 'y' }], oneTarget: null, noCounterplay: false, stem: 1 });
    expect(many.saidTryWhy).toBe(false);
  });
});
