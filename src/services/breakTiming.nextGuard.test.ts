// The break backed by a minor, and the queen move that adds the next guard
// (video 4 game 1: …Nc6 guards e5, then …Qd6 brings the queen onto it).
import { describe, it, expect } from 'vitest';
import { breakPrep, breakPrepLine } from './breakTiming';

describe('breakPrep: the queen as the next guard on the break square', () => {
  const FEN = 'rnbq2k1/ppp1prb1/6pp/2Np4/3P4/2P2N1P/PP3PP1/R1BQK2R b KQ - 1 10';
  it('…Nc6 guards e5; …Qd6 next adds the queen', () => {
    const p = breakPrep(FEN, 'Nc6', []);
    expect(p).toMatchObject({ reason: 'backs-square', brk: { to: 'e5' }, nextGuard: { san: 'Qd6', to: 'd6' } });
    expect(breakPrepLine(p!, FEN, 'your')).toBe('This gets the …e5 break ready. Now your knight guards e5, the square the break needs. Next, …Qd6 adds your queen as one more guard on e5.');
  });
  it('control: the queen move itself (…Qd6 backing e5) names no next guard', () => {
    const fen = 'r1bq2k1/ppp1p1b1/2n3pp/2Np4/3P1r2/2PQ1N1P/PP3PP1/R3K2R b KQ - 1 12';
    expect(breakPrep(fen, 'Qd6', [])?.nextGuard).toBeNull();
  });
});
