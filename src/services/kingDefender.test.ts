import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { kingDefender } from './kingDefender';

const G = 'e4 e6 d4 d5 e5 c5 Nf3 Nc6 Bd3 c4 Be2 b5 b3 Qb6 a4 Ba6 axb5 Bxb5 bxc4 Bxc4 Bxc4 dxc4 O-O f6 exf6 Nxf6 Re1';
const fen = (sans: string): string => { const c = new Chess(); for (const s of sans.split(' ')) c.move(s); return c.fen(); };

describe('kingDefender — the king is a poor defender (6si_sctYAS0, 14…Kf7)', () => {
  it('after 14…Kf7, with the engine wanting a check: their king guards e6', () => {
    const r = kingDefender(fen(G), fen(`${G} Kf7`), 'w', ['f3g5']);
    expect(r?.text).toBe('Their king came to f7 to guard the pawn on e6. A king is a poor defender: one check and it has to move.');
    expect(r?.text).not.toMatch(/Ng5|g5/);
  });
  it('silent when the engine wants no check', () => {
    expect(kingDefender(fen(G), fen(`${G} Kf7`), 'w', ['c2c3'])).toBeNull();
  });
});
