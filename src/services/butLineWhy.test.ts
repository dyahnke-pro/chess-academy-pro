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

  // 🔒 "WORKS NOW" SAYS NO TRY, SO IT CLAIMS NONE (decision baseline, Colle
  // 800, 2026-12-03). Every `works-now` form is the lead alone — the tries
  // are nowhere in it — yet it reported `but.saidWhy`, so `pictureVerdict`
  // stamped `tempting:<uci>` on a sentence it never speaks. Whenever that
  // try's OWN fact ranked first, the composer held the whole verdict
  // `already-said` and the lead went with it: plies 31, 35 and 45 each lost
  // "the direct way works now: …" while the board had a winning direct way.
  // The teaching is the lead; it must not die for a claim the words never make.
  it('the "works now" verdict claims no try — its words never say one', () => {
    for (const stem of [0, 1, 2, 3]) {
      const v = renderPictureVerdict({ kind: 'works-now', step: 1, mine: true, works: 'Rxe5', butTries: [{ name: '…Nxe3', why: WHY }], oneTarget: null, noCounterplay: false, stem });
      expect(v.saidTryWhy).toBe(false);
      // Not vacuous: the try is genuinely absent from every form it can speak.
      for (const text of [v.text, v.afterStanding, v.joined]) {
        expect(text).not.toContain('Nxe3');
        expect(text).not.toContain('sting');
      }
      expect(`${v.text} ${v.afterStanding}`).toContain('Rxe5');
    }
    // The forms that DO carry the butLine still claim their try.
    const says = renderPictureVerdict({ kind: 'no-direct-way', step: 0, mine: true, works: null, butTries: [{ name: '…Nxe3', why: WHY }], oneTarget: null, noCounterplay: false, stem: 1 });
    expect(says.saidTryWhy).toBe(true);
    expect(says.text).toContain('sting');
  });
});
