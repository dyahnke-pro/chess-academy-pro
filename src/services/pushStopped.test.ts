import { describe, it, expect } from 'vitest';
import { pushStopped } from './pushStopped';

describe('pushStopped (Naroditsky, lLkqjBOGgek: "…a5 is the natural answer to stop b4")', () => {
  it('17…a5 after a3: b4 drops a pawn — the a3 pawn guards b4, but the queen on d2 is blocked and …Nd5 and …Qd6 join in', () => {
    expect(pushStopped('r3r1k1/pp3ppp/2pq4/3n1b2/3Pp3/P3P2P/1P1QBPPN/R1R3K1 b - - 0 17', 'a5')).toMatchObject({ push: 'b4', trades: false });
  });
});
