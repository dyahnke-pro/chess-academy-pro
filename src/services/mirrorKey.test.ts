import { afterEach, describe, expect, it } from 'vitest';
import { mirrorKeyedText, mirrorOrder, mirrorOrderWithin, setMirrorBoard, setMirrorKey } from './mirrorKey';

afterEach(() => { setMirrorKey(null); setMirrorBoard(null); });

describe('mirrorKey', () => {
  it('reads the price a sentence puts on a refutation as one token (each surface prices by its own read)', () => {
    setMirrorKey([{ text: 'Rxe6+ first — d5 straight away would run into …Nd8, and the engine rates it about a pawn worse.', order: 5, boards: null }]);
    expect(mirrorOrder('Rxe6+ first — d5 straight away would run into …Nd8, and the engine rates it about half a pawn worse.')).toBe(5);
    expect(mirrorOrder('Rxe6+ first — d5 straight away would run into …Nb4, and the engine rates it about a pawn worse.')).toBeNull();
  });
  it('keeps only the keyed sentences of a fact, in its order', () => {
    setMirrorKey([{ text: 'b3 adds a second attacker on their pawn on c4.', order: 3, boards: null }, { text: 'A. B.', order: 1, boards: null }]);
    expect(mirrorKeyedText('b3 adds a second attacker on their pawn on c4. Now it is hit as often as it is guarded.')).toEqual({ text: 'b3 adds a second attacker on their pawn on c4.', order: 3 });
    expect(mirrorKeyedText('Z. A. B. b3 adds a second attacker on their pawn on c4.')).toEqual({ text: 'A. B. b3 adds a second attacker on their pawn on c4.', order: 1 });
    expect(mirrorKeyedText('Nothing of his.')).toBeNull();
  });
  it('does nothing with no key', () => {
    expect(mirrorKeyedText('b3 adds a second attacker on their pawn on c4.')).toBeNull();
  });
  // THE KEY HAS A BOARD (builder 26's find on 1671V8LrEwk: the luft sentence keyed at one move was spoken on
  // many plies and counted as his). A keyed sentence passes only on a board he said it on.
  describe('a keyed sentence passes only on its own boards', () => {
    // 1671V8LrEwk: the board where he says the luft idea (…g6, game ply 50), and a later game board
    // (…Re1, ply 52) where the old key said it again.
    const HIS_BEFORE = '4r1k1/p4ppp/1pp5/n2p4/P7/2q2N1P/5PP1/1Q3BK1 b - - 2 25';
    const HIS_AFTER = '4r1k1/p4p1p/1pp3p1/n2p4/P7/2q2N1P/5PP1/1Q3BK1 w - - 0 26';
    const OTHER_BEFORE = '4r1k1/p4p1p/1pp3p1/n2p4/P7/2q4P/5PPN/1Q3BK1 b - - 1 26';
    const OTHER_AFTER = '6k1/p4p1p/1pp3p1/n2p4/P7/2q4P/5PPN/1Q2rBK1 w - - 2 27';
    const LUFT = 'Your king has no flight square off the back rank, so the last safety step is luft.';
    const bk = (f: string): string => f.split(' ').slice(0, 3).join(' ');
    it('speaks on the board he said it on (the move lands there), and on the board the move is chosen on', () => {
      setMirrorKey([{ text: LUFT, order: 7, boards: [{ after: bk(HIS_AFTER) }, { at: bk(HIS_BEFORE) }] }]);
      setMirrorBoard({ fenBefore: HIS_BEFORE, fenAfter: HIS_AFTER });
      expect(mirrorOrder(LUFT)).toBe(7);
      expect(mirrorKeyedText(`${LUFT} Something else.`)).toEqual({ text: LUFT, order: 7 });
    });
    it('holds it on any other board (the old key let it through on every ply)', () => {
      setMirrorKey([{ text: LUFT, order: 7, boards: [{ after: bk(HIS_AFTER) }, { at: bk(HIS_BEFORE) }] }]);
      setMirrorBoard({ fenBefore: OTHER_BEFORE, fenAfter: OTHER_AFTER });
      expect(mirrorOrder(LUFT)).toBeNull();
      expect(mirrorKeyedText(`${LUFT} Something else.`)).toBeNull();
      expect(mirrorOrderWithin(`Here: ${LUFT}`)).toBeNull();
      setMirrorBoard(null);
      expect(mirrorOrder(LUFT)).toBeNull();
    });
    it('matches a transposition into his board (position, not ply or move counters)', () => {
      setMirrorKey([{ text: LUFT, order: 7, boards: [{ after: bk(HIS_AFTER) }] }]);
      setMirrorBoard({ fenBefore: OTHER_BEFORE, fenAfter: HIS_AFTER.replace(/ \d+ \d+$/, ' 4 40') });
      expect(mirrorOrder(LUFT)).toBe(7);
    });
    it('a boardless idea is said wherever its computer says it', () => {
      setMirrorKey([{ text: LUFT, order: 7, boards: null }]);
      expect(mirrorOrder(LUFT)).toBe(7);
    });
  });
});
