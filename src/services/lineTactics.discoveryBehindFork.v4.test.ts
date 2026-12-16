// The discovery behind a "fork" (mirror 26ZXZEiudhA #154): after …Nxe5,
// Qxf4 runs into …Nd3+, and the queen on f4 is won by the queen on d6 the
// knight uncovered (Rxd3 …Qxf4+), not by the knight. Control: a plain knight
// fork that the knight itself cashes stays a fork.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { strikesInLine } from './lineTactics';
import { renderLineTactic } from './teachingSentence';

const uci = (fen: string, sans: string[]): string[] => { const c = new Chess(fen); return sans.map((s) => { const m = c.move(s); return `${m.from}${m.to}${m.promotion ?? ''}`; }); };

describe('a fork whose piece is won by the slider it uncovered', () => {
  it('names the discovered attack with check on …Nd3+', () => {
    const fen = 'r5k1/2p1p1b1/1p1q2pp/p2pnb2/3P1r2/1NP4P/PP1Q1PP1/2KR3R w - - 0 17';
    const s = strikesInLine(fen, uci(fen, ['Qxf4', 'Nd3+', 'Rxd3', 'Qxf4+', 'Rd2']));
    const d = s.find((t) => t.at === 1);
    expect(d?.motif).toBe('discovered');
    expect(d?.uncovered).toMatchObject({ piece: 'q', square: 'd6' });
    expect(d?.wins).toMatchObject({ piece: 'q', square: 'f4' });
    const text = renderLineTactic({ role: 'try', strike: d!, fen, tryFirst: 'Qxf4', played: null, candidateWhy: null }, 'b');
    expect(text).toMatch(/discovered attack: it gives check and uncovers your queen on d6 onto their queen on f4/);
  });
  it('a knight fork the knight itself cashes stays a fork', () => {
    const fen = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1';
    const s = strikesInLine(fen, uci(fen, ['Nc7+', 'Kd7', 'Nxa8']));
    expect(s.find((t) => t.at === 0)?.motif).toBe('fork');
  });
});
