// The decoy (mirror 26ZXZEiudhA #142): …Bxc3 Rxc3 …Rxc3 Kxc3 draws their king
// to c3, where …Rc1+ comes with check and buys the move for …h1=Q (the
// engine's line, depth 12). Control: the …Rxc3 line where the king never
// takes back is no decoy.
import { describe, it, expect } from 'vitest';
import { strikesInLine } from './lineTactics';
import { renderLineTactic } from './teachingSentence';

const FEN = '2r3k1/4p3/5b2/5Pp1/1P6/1KP1RP2/1R5p/7r b - - 1 36';

describe('decoy', () => {
  it('…Bxc3 draws the king to c3', () => {
    const s = strikesInLine(FEN, ['f6c3', 'e3c3', 'c8c3', 'b3c3', 'h1c1', 'b2c2', 'h2h1q', 'c2c1']);
    const d = s.find((t) => t.motif === 'decoy');
    expect(d?.targets[0]).toMatchObject({ piece: 'k', square: 'c3' });
    const text = renderLineTactic({ role: 'line', strike: d!, fen: FEN, tryFirst: null, played: null, candidateWhy: null }, 'b');
    expect(text).toMatch(/draw their king to c3: after Kxc3, …Rc1\+ comes with check, and that gains the move for …h1=Q/);
  });
  it('control: the king never takes back — no decoy', () => {
    const s = strikesInLine(FEN, ['c8c3', 'e3c3', 'f6c3', 'b2h2', 'h1h2', 'b4b5']);
    expect(s.some((t) => t.motif === 'decoy')).toBe(false);
  });
});
