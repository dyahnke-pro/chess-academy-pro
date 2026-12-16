import { afterEach, describe, expect, it } from 'vitest';
import { mirrorKeyedText, mirrorOrder, setMirrorKey } from './mirrorKey';

afterEach(() => setMirrorKey(null));

describe('mirrorKey', () => {
  it('reads the price a sentence puts on a refutation as one token (each surface prices by its own read)', () => {
    setMirrorKey([{ text: 'Rxe6+ first — d5 straight away would run into …Nd8, and the engine rates it about a pawn worse.', order: 5 }]);
    expect(mirrorOrder('Rxe6+ first — d5 straight away would run into …Nd8, and the engine rates it about half a pawn worse.')).toBe(5);
    expect(mirrorOrder('Rxe6+ first — d5 straight away would run into …Nb4, and the engine rates it about a pawn worse.')).toBeNull();
  });
  it('keeps only the keyed sentences of a fact, in its order', () => {
    setMirrorKey([{ text: 'b3 adds a second attacker on their pawn on c4.', order: 3 }, { text: 'A. B.', order: 1 }]);
    expect(mirrorKeyedText('b3 adds a second attacker on their pawn on c4. Now it is hit as often as it is guarded.')).toEqual({ text: 'b3 adds a second attacker on their pawn on c4.', order: 3 });
    expect(mirrorKeyedText('Z. A. B. b3 adds a second attacker on their pawn on c4.')).toEqual({ text: 'A. B. b3 adds a second attacker on their pawn on c4.', order: 1 });
    expect(mirrorKeyedText('Nothing of his.')).toBeNull();
  });
  it('does nothing with no key', () => {
    expect(mirrorKeyedText('b3 adds a second attacker on their pawn on c4.')).toBeNull();
  });
});
