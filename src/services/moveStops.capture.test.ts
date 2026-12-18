// moveStops, their capture stopped by a pin (Danya gold move-purpose,
// 6si_sctYAS0 7.Bb5: "Bb5 is prophylaxis against …fxe5").
import { describe, it, expect } from 'vitest';
import { moveStops } from './moveStops';

describe('moveStops: capture', () => {
  it('Bb5 pins the c6 knight, so …fxe5 no longer wins the e5 pawn', () => {
    const s = moveStops('r1bqkbnr/pp4pp/2n1pp2/3pP3/3p4/3B1N2/PPP2PPP/RNBQ1RK1 w kq - 0 7', 'Bb5', true).find((x) => x.kind === 'capture');
    expect(s).toMatchObject({ kind: 'capture', san: '…fxe5', clause: 'stops …fxe5, which would take your pawn on e5, and the trades there favour them' });
  });
  it('a move that simply guards the target is not this stop (Re1 guards e5 directly)', () => {
    const s = moveStops('r1bqkbnr/pp4pp/2n1pp2/3pP3/3p4/3B1N2/PPP2PPP/RNBQ1RK1 w kq - 0 7', 'Re1', true).find((x) => x.kind === 'capture' && x.san === '…fxe5');
    expect(s).toBeUndefined();
  });
});
