import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { REVIEW_ASKS_QUESTIONS, REVIEW_ASKS_CRITICAL_CARD, REVIEW_TRIES_PER_QUESTION } from './CoachGameReview';

// REVIEW ASKS AT ITS TURNING POINTS, ANSWERED ON THE BOARD (David 2026-12-05:
// "the answer is in the form of the move … playing it on the board"). The
// turning-point stop is on; the chip card stays off; each stop sits behind its
// own switch.
const src = readFileSync(resolve(__dirname, 'CoachGameReview.tsx'), 'utf8');

describe('review questions', () => {
  it('the turning point asks; the chip card does not', () => {
    expect(REVIEW_ASKS_QUESTIONS).toBe(true);
    expect(REVIEW_ASKS_CRITICAL_CARD).toBe(false);
    expect(REVIEW_TRIES_PER_QUESTION).toBe(2);
  });
  it('every question opens only behind its switch', () => {
    const openers: Array<[string, string]> = [['setTurningActive(planned)', 'if (REVIEW_ASKS_QUESTIONS'], ['setCriticalCard(criticalMoment)', 'if (REVIEW_ASKS_CRITICAL_CARD']];
    for (const [o, gate] of openers) {
      const at = src.indexOf(o);
      expect(at, `${o} not found — re-check this gate`).toBeGreaterThan(0);
      expect(src.indexOf(o, at + 1), `${o} opens from a second place`).toBe(-1);
      const before = src.slice(Math.max(0, at - 3000), at);
      expect(before.lastIndexOf(gate), `${o} opens without its switch`).toBeGreaterThan(-1);
    }
    expect(src, 'the why-picker came back').not.toMatch(/reviewFaucet\.raiseSlipPrompt|raiseSlipPrompt\(/);
  });
  it('a wrong try is refuted on the board before the second try', () => {
    expect(src).toMatch(/readWrongTry\(fenAsked, tried, reviewRefutationEngine,/);
    expect(src).toMatch(/lineWalk\.walk\(r\.line\)/);
  });
});
