// THE CAPTURE A LINE FORBIDS (`pinnedCaptures`) on the Danya gold boards.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { pinnedCaptures } from './pinnedCaptures';
import { renderPinnedCapture } from './teachingSentence';

const say = (fen: string, student: 'w' | 'b', arrived: string | null = null): string[] => pinnedCaptures(fen, arrived).map((c) => renderPinnedCapture(c.data, student));
const after = (fen: string, san: string): string => { const c = new Chess(fen); c.move(san); return c.fen(); };

describe('pinnedCaptures', () => {
  it('the d4 knight is untouchable: …exd4 pins their own queen (KNwKz9Ssi8c, after Bg5)', () => {
    const t = say('rnbr4/pp2kppp/5n2/4p1B1/2BNq3/2P5/PP3PPP/R2QR1K1 b - - 1 14', 'w');
    console.log(t);
    expect(t.some((x) => /^If …exd4, their queen on e4 is left pinned to their king on e7, and Rxe4\+? wins it\.$/.test(x))).toBe(true);
  });
  it('after dxe5, …Nxe5 is illegal: the d7 knight is pinned (475QvJRimkI)', () => {
    const t = say(after('2k2rn1/ppqnr2p/2pb1pp1/4p3/2NPP3/2PBBR1Q/PP4PP/5RK1 w - - 2 19', 'dxe5'), 'w', 'e5');
    expect(t).toContain('Their knight on d7 is pinned to their king on c8 by the queen on h3, so it cannot take your pawn on e5.');
  });
  it('…fxe5 drops the f8 rook down the f-file (475QvJRimkI)', () => {
    const t = say(after('2k2rn1/ppqnr2p/2pb1pp1/4p3/2NPP3/2PBBR1Q/PP4PP/5RK1 w - - 2 19', 'dxe5'), 'w');
    expect(t.some((x) => /^If …fxe5, the f-file opens onto their rook on f8, and Rxf8\+? wins it\.$/.test(x))).toBe(true);
  });
  it('the starting position and an open Italian say nothing', () => {
    expect(say(new Chess().fen(), 'w')).toEqual([]);
    expect(say('r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'w')).toEqual([]);
  });
});
