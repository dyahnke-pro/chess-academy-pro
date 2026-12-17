import { describe, it, expect } from 'vitest';
import { newPhraseMemory, phrasesNoted, phrasesSpoken, sayIdea } from './phraseMemory';
import { buildReviewMoveTeaching } from '../services/reviewMoveTeaching';

/** Say it: pick the words and speak them (the surface's commit). */
const say = (m: ReturnType<typeof newPhraseMemory>, k: string, forms: string[]): string => { const t = sayIdea(m, k, forms); phrasesSpoken(m, [t]); return t; };

describe('sayIdea — full once, then rotated references', () => {
  it('teaches in full the first time, then rotates the short forms, deterministically', () => {
    const forms = ['full', 'a', 'b'];
    const m = newPhraseMemory();
    expect([1, 2, 3, 4, 5].map(() => say(m, 'k', forms))).toEqual(['full', 'a', 'b', 'a', 'b']);
    const again = newPhraseMemory();
    expect([1, 2, 3].map(() => say(again, 'k', forms))).toEqual(['full', 'a', 'b']);
  });
  it('keys are separate ideas; no memory means the full form', () => {
    const m = newPhraseMemory();
    say(m, 'x', ['x0', 'x1']);
    expect(sayIdea(m, 'y', ['y0', 'y1'])).toBe('y0');
    expect(sayIdea(null, 'x', ['x0', 'x1'])).toBe('x0');
  });
});

// THE MEMORY COUNTS WHAT WAS SAID (builder 27, 1671V8LrEwk: "They went for g3, which makes luft — the same
// back-rank insurance." on a luft computed earlier and never spoken). A phrase computed and held leaves the
// next saying in full; the reference form comes only after the full form was heard.
describe('the wording memory advances only on what was spoken', () => {
  it('a computed-but-unsaid phrase does not count', () => {
    const m = newPhraseMemory();
    expect(sayIdea(m, 'k', ['full', 'ref'])).toBe('full');
    phrasesSpoken(m, ['something else entirely.']); // the fact was held: not said
    expect(sayIdea(m, 'k', ['full', 'ref'])).toBe('full');
    phrasesSpoken(m, ['You play it — full.']);
    expect(sayIdea(m, 'k', ['full', 'ref'])).toBe('ref');
  });
  it('the luft read on two real boards: held on the first, said in full on the second', () => {
    // 1671V8LrEwk: their h3 (luft) computed by Review's board teacher, held; then their g3 later.
    const m = newPhraseMemory();
    const first = buildReviewMoveTeaching('r3r1k1/pp3ppp/8/3p4/8/2P2N2/P4PPP/R3R1K1 w - - 0 20', 'h3', false, m) ?? '';
    expect(first).toMatch(/breathing hole/);
    expect(phrasesNoted(m)).toContain('luft');
    phrasesSpoken(m, []);
    const second = buildReviewMoveTeaching('r3r1k1/pp3pp1/7p/3p4/8/2P2N2/P4PPP/R3R1K1 w - - 0 21', 'g3', false, m) ?? '';
    expect(second).toMatch(/breathing hole/);
    expect(second).not.toMatch(/same back-rank insurance/);
    phrasesSpoken(m, [second]);
    const third = buildReviewMoveTeaching('r3r1k1/pp3pp1/7p/3p4/8/2P2NP1/P4P1P/R3R1K1 w - - 0 22', 'Kg2', false, m);
    expect(m.get('luft')).toBe(1);
    void third;
  });
});
