import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { lostSquares } from './lostSquares';

const before = (sans: string): string => { const c = new Chess(); for (const s of sans.split(' ').filter(Boolean)) c.move(s); return c.fen(); };

describe('lostSquares', () => {
  it('a knight that leaves c3 no longer guards e4 — and the student knight on f6 jumps in', () => {
    // White's knight on c3 guards e4; once it goes to b5, nothing of White's does.
    const fen = '4k3/8/5n2/8/8/2N5/8/4K3 w - - 0 1';
    const r = lostSquares(fen, 'Nb5', 'b');
    expect(r.map((x) => x.square)).toContain('e4');
    expect(r.find((x) => x.square === 'e4')?.reach).toBe('Ne4');
    expect(r.find((x) => x.square === 'e4')?.text).toMatch(/Their knight left c3, and e4 lost its guard/);
  });
  it('a square another of their pieces still guards is not lost', () => {
    const fen = '4k3/8/5n2/8/8/2NB4/8/4K3 w - - 0 1';
    expect(lostSquares(fen, 'Nb5', 'b').map((x) => x.square)).not.toContain('e4');
  });
  it('reads only their move: the student moving gives nothing', () => {
    expect(lostSquares(before('e4'), 'e5', 'b')).toEqual([]);
  });
});
