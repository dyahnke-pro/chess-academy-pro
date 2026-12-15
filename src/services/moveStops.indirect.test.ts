// Indirect defence (mirror -FRuDd_oXz4 #330, #331): Re6 leaves the knight on
// h3 where it is, with no new guard, and …g4 now runs into Rg6+ and Rxg4.
import { describe, it, expect } from 'vitest';
import { moveStops } from './moveStops';

const FEN = '5rk1/p1p5/3p3p/2pP2pr/2P2p1q/5Q1N/P1P2P2/4RK1R w - - 0 27';

describe('moveStops: a threat answered indirectly', () => {
  it('Re6: …g4 is met by a check and the capture of the pawn', () => {
    const s = moveStops(FEN, 'Re6', true).find((x) => x.kind === 'indirect');
    expect(s).toBeDefined();
    expect(s!.san).toBe('…g4');
    expect(s!.clause).toMatch(/^defends your (queen on f3|knight on h3|queen|knight) indirectly: the (queen|knight) is not moved and gets no new guard, but after …g4, Rg6\+ is check, and whatever they answer, Rxg4 takes the pawn that made the threat$/);
  });
  it('control: Re7 has no check on the g-file, so nothing indirect is claimed', () => {
    expect(moveStops(FEN, 'Re7', true).find((x) => x.kind === 'indirect')).toBeUndefined();
  });
  it('control: a quiet king move claims nothing indirect either', () => {
    expect(moveStops(FEN, 'Ke2', true).find((x) => x.kind === 'indirect')).toBeUndefined();
  });
});
