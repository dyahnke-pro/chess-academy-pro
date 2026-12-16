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

describe('stock phrase say-once keys', () => {
  it('two different centre fundamentals carry different keys', () => {
    const a = phraseClaims(D5, 'd5', ['Ne7', 'Nxe5']);
    const b = phraseClaims(BXC3, 'bxc3', ['Ng6', 'c4']);
    expect(a.length).toBeGreaterThan(0);
    expect(b.length).toBeGreaterThan(0);
    for (const k of b) expect(a).not.toContain(k);
  });
  it('the same fundamental keeps one key (it is still said once)', () => {
    const a = phraseClaims(BXC3, 'bxc3', ['Ng6', 'c4']);
    const again = phraseClaims(BXC3, 'bxc3', ['Ng6', 'c4']);
    expect(again).toEqual(a);
  });
});
