// A threat stopped by guarding its target (mirror -FRuDd_oXz4 #67: "if the
// knight goes to d2, White walks into …Qd7"): Ng1 is the retreat that covers h3.
import { describe, it, expect } from 'vitest';
import { moveStops } from './moveStops';

const FEN = 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBNPP/P1P2P1K/R2Q1R2 w - - 1 14';

describe('moveStops: the move guards what their quiet move would win', () => {
  it('Ng1 stops …Qd7, which would hit the pawn on h3', () => {
    const s = moveStops(FEN, 'Ng1', true).find((x) => x.san === '…Qd7');
    expect(s?.clause).toBe('stops …Qd7, which would hit your pawn on h3: from g1 your knight guards it');
  });
  it('control: Nd2 does not guard h3, so it stops nothing there', () => {
    expect(moveStops(FEN, 'Nd2', true).find((x) => x.san === '…Qd7')).toBeUndefined();
  });
});
