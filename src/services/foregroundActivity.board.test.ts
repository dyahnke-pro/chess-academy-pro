import { describe, it, expect } from 'vitest';
import { holdForBoard, waitWhileBoardHeld } from './foregroundActivity';

const fast = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, Math.min(ms, 5)); });

describe('a board in play holds background review reads', () => {
  it('is held while any hold is live, released once each', async () => {
    await waitWhileBoardHeld(fast);
    const a = holdForBoard();
    const b = holdForBoard();
    a(); a();
    let waited = false;
    const wait = waitWhileBoardHeld(fast).then(() => { waited = true; });
    await new Promise((r) => setTimeout(r, 20));
    expect(waited).toBe(false);
    b();
    await wait;
    expect(waited).toBe(true);
  });
});
