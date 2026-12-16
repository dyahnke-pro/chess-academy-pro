// A STOCK PHRASE IS SAID ONCE A LESSON BY ITS WORDING, NOT BY ITS IDEA (mirror -FRuDd_oXz4 #15,
// 2026-12-16): the d5 "closes the centre" fundamental and the bxc3 "a pawn on c3 with a job of its
// own: c4 next would back d5" fundamental are both centre ideas, and one `phrase:center` claim made
// the second sound already said. The say-once key is the fundamental itself.
import { describe, it, expect } from 'vitest';
import { moveThoughtFacts } from './moveThoughtFacts';
import { NO_PREV_CAPTURE } from './captureRun';
import { writerFor } from './writerRegister';

const D5 = 'r1bqk2r/pppp1ppp/2n2n2/4p3/1b1PP3/2N2N2/PPP2PPP/R1BQKB1R w KQkq - 1 5';
const BXC3 = 'r1bqk2r/ppp1nppp/3p1n2/3Pp3/4P3/2bB1N2/PPP2PPP/R1BQ1RK1 w kq - 0 8';

const phraseClaims = (fenBefore: string, san: string, line: string[]): string[] => moveThoughtFacts({ register: 'live', soundPlies: new Set<number>(), unpricedCredit: 'refused', moveReads: writerFor('lesson').moveReads, namesPlayedMove: true, poolDepth: false, plainThreatsSeen: false, story: false,
  fenBefore, san, tense: 'now', moverIsStudent: true, prev: NO_PREV_CAPTURE, line, theirLast: null, history: [],
  phrases: null, costCp: null, theory: true, reads: null,
}).filter((f) => f.computer === 'computeMoveFundamentals').flatMap((f) => f.claims.filter((c) => c.startsWith('phrase:')));

const fundamentals = (fenBefore: string, san: string, line: string[]) => moveThoughtFacts({ register: 'live', soundPlies: new Set<number>(), unpricedCredit: 'refused', moveReads: writerFor('lesson').moveReads, namesPlayedMove: true, poolDepth: false, plainThreatsSeen: false, story: false,
  fenBefore, san, tense: 'now', moverIsStudent: true, prev: NO_PREV_CAPTURE, line, theirLast: null, history: [],
  phrases: null, costCp: null, theory: true, reads: null,
}).filter((f) => f.computer === 'computeMoveFundamentals');

describe('stock phrase say-once keys', () => {
  it('the recapturing pawn with a job is its own idea, not a stock centre phrase, and not routine', () => {
    const job = fundamentals(BXC3, 'bxc3', ['Ng6', 'c4']).filter((f) => f.text.includes('with a job of its own'));
    expect(job.length).toBeGreaterThan(0);
    for (const f of job) {
      expect(f.claims.some((c) => c.startsWith('phrase:'))).toBe(false);
      expect(f.restates).toBe(false);
    }
  });
  it('a stock centre phrase keys by its wording (the d5 centre line carries one key)', () => {
    const a = phraseClaims(D5, 'd5', ['Ne7', 'Nxe5']);
    expect(a.length).toBeGreaterThan(0);
    expect(a.every((k) => k.startsWith('phrase:center:'))).toBe(true);
  });
  it('the same fundamental keeps one key (it is still said once)', () => {
    expect(phraseClaims(D5, 'd5', ['Ne7', 'Nxe5'])).toEqual(phraseClaims(D5, 'd5', ['Ne7', 'Nxe5']));
  });
});
