import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { ownThreat } from './ownThreat';

// Naroditsky's Alapin speedrun (uJro3yCDEgk), 23.Rd1: the rook covers d5, and
// a4 next leaves the rook on b5 with no square.
const ALAPIN = 'e4 c5 c3 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bb5+ Bd7 Bxd7+ Nbxd7 O-O Be7 dxc5 Bxc5 Re1+ Ne4 Qxd5 Bxf2+ Kf1 Bxe1 Qxe4+ Qe7 Qxe7+ Kxe7 Kxe1 Rhe8 Be3 Kf8 Kf2 Ne5 Nxe5 Rxe5 Nd2 Rae8 Re1 f5 Nf3 Rb5 b4 b6'.split(' ');

describe('ownThreat — a quiet trap', () => {
  it('Rd1 threatens a4, trapping the rook on b5', () => {
    const c = new Chess();
    for (const s of ALAPIN) c.move(s);
    const o = ownThreat(c.fen(), 'Rd1');
    expect(o?.trap).toBe(true);
    expect(o?.carry.san).toBe('a4');
    expect(o?.won).toEqual({ square: 'b5', piece: 'r' });
  });
  it('the move before it set no trap', () => {
    const c = new Chess();
    for (const s of ALAPIN.slice(0, -2)) c.move(s);
    expect(ownThreat(c.fen(), 'b4')?.trap ?? false).toBe(false);
  });
});
