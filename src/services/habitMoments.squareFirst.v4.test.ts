// Take the square first (mirror 26ZXZEiudhA #157): …c5 takes d4 before their
// knight on b3 can jump there. Control: with no knight that reaches d4 the
// habit is not said.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';

const run = (fen: string) => habitMoments({ fenBefore: fen, san: 'c5', history: [], student: 'b', before: [], after: [], every: null, clock: null }).find((x) => x.kind === 'square-first');

describe('square-first', () => {
  it('…c5 takes d4 from the knight on b3', () => {
    const m = run('r5k1/2p1p3/1p3bpp/p2R1b2/5r2/1NP2P1P/PP4P1/2K4R b - - 0 20');
    expect(m).toMatchObject({ square: 'd4', knight: 'b3' });
    expect(renderHabitMoment(m!, '…c5', 'k')).toMatch(/d4/);
  });
  it('control: no knight of theirs reaches d4', () => {
    expect(run('r5k1/2p1p3/1p3bpp/p2R1b2/5r2/2P2P1P/PP4P1/2K4R b - - 0 20')).toBeUndefined();
  });
});
