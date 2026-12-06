import { describe, it, expect } from 'vitest';
import { boardHeld, holdForBoard, waitWhileBoardHeld } from './foregroundActivity';

describe('a board in play holds background review reads', () => {
  it('is held while any hold is live, released once each', async () => {
    expect(boardHeld()).toBe(false);
    const a = holdForBoard();
    const b = holdForBoard();
    a(); a();
    expect(boardHeld()).toBe(true);
    let waited = false;
    const wait = waitWhileBoardHeld((ms) => new Promise((r) => { setTimeout(r, Math.min(ms, 5)); })).then(() => { waited = true; });
    await new Promise((r) => setTimeout(r, 20));
    expect(waited).toBe(false);
    b();
    await wait;
    expect(boardHeld()).toBe(false);
  });
});
