// Mirror build 15, 6si_sctYAS0 #50: e5 is no threat because the knight on
// f3 guards it — the guard rides with every unit the sentence clears.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

// The line board before c3 (…Rd8 played): White to move.
const FEN = '3rkbnr/p4ppp/1qn1p3/4P3/2pP4/5N2/2P2PPP/RNBQ1RK1 w k - 2 13';
const run = (fen: string, san: string) =>
  habitMoments({ fenBefore: fen, san, history: [], student: 'w', before: [], after: [], every: null, clock: null });

describe('attacked-not-threat — every unit it clears names its guard', () => {
  it('c3: the pawn on e5 is safe because the knight on f3 guards it', () => {
    const m = run(FEN, 'c3').find((x) => x.kind === 'attacked-not-threat');
    expect(m).toBeDefined();
    const text = renderHabitMoment(m!, 'c3', 'k');
    expect(text).toContain('Your pawn on e5 is safe too: their knight on c6 hits it, but your pawn on d4 and knight on f3 guard it.');
    expect(text).not.toContain('The same goes for');
  });
  it('control: with no knight on f3 and no pawn on d4 the e5 pawn hangs — no "no threat" moment at all', () => {
    const fen = '3rkbnr/p4ppp/1qn1p3/4P3/2p5/8/2P2PPP/RNBQ1RK1 w k - 2 13';
    expect(run(fen, 'c3').some((x) => x.kind === 'attacked-not-threat')).toBe(false);
  });
});
