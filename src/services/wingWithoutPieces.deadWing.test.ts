// Builder 5, Danya gold 475QvJRimkI#117: which wing the play belongs on.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { deadWing, deadWingAfter } from './wingWithoutPieces';

const BEFORE = '2k1rrn1/ppqn1p1p/2pb2p1/4p3/2NPP3/2PBBRQ1/PP4PP/5RK1 b - - 1 17';
const G117 = '2k1rrn1/ppqn3p/2pb1pp1/4p3/2NPP3/2PBBRQ1/PP4PP/5RK1 w - - 0 18';

describe('deadWing — 475QvJRimkI#117', () => {
  it('the gold board is the board after …f6', () => {
    const c = new Chess(BEFORE); c.move('f6');
    expect(c.fen()).toBe(G117);
  });
  it('the queenside is dead (closed files, no contact, nothing hit) though the king is there; the play is centre and kingside', () => {
    const d = deadWingAfter(BEFORE, 'f6');
    expect(d).not.toBeNull();
    expect(d!).toMatchObject({ wing: 'queenside', kings: ['c8'], side: 'w' });
    expect(d!.action).toEqual(['d6', 'e5', 'f6', 'g6']);
    expect(deadWing(G117)?.wing).toBe('queenside');
  });
  it('is silent where a wing file is open (the opening position has no closed-and-quiet wing with contact elsewhere)', () => {
    expect(deadWing('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBeNull();
    // A half-open c-file: the queenside is not dead.
    expect(deadWing('2k1rrn1/ppqn3p/3b1pp1/4p3/2NPP3/2PBBRQ1/PP4PP/5RK1 w - - 0 18')).toBeNull();
  });
  it('is silent on a quiet piece move when the same wing was already dead (not new)', () => {
    const c = new Chess(G117); c.move('Qh3');
    expect(deadWingAfter(c.fen(), 'Re7')).toBeNull();
  });
});
