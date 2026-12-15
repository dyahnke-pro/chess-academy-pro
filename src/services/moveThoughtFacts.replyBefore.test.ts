import { describe, it, expect } from 'vitest';
import { replyBefore } from './moveThoughtFacts';

// The locked video, 30.Qe6: the critical-moment count was anchored on the
// student's own move ("After their queen to e6 …"). The anchor is the reply
// that MADE the board: the move before.
describe('replyBefore — the move that made the board', () => {
  it('is the last move of the history, on the board it was played from', () => {
    const r = replyBefore(['e4', 'e5', 'Nf3']);
    expect(r?.san).toBe('Nf3');
    expect(r?.fenBefore.split(' ')[1]).toBe('w');
    expect(r?.fenBefore.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR')).toBe(true);
  });
  it('is null with no move played, or a history that does not replay', () => {
    expect(replyBefore([])).toBeNull();
    expect(replyBefore(['e4', 'Ke3'])).toBeNull();
  });
});
