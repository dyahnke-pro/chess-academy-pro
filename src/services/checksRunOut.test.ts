// The checks of the side that is behind end in a guarded block: said with the line and the guard.
import { describe, it, expect } from 'vitest';
import { checksRunOut } from './noSafeChecks';

describe('checksRunOut', () => {
  it('their queen checks twice, then the knight blocks with the queen guarding it', () => {
    const r = checksRunOut('r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1Q2/P1P2PK1/R4RN1 b - - 1 20', 'w');
    expect(r?.text).toBe('Their checks run out: after …Qg5+ Kh2 …Qh4+, Nh3 steps in between, and your queen on f3 guards the knight, so no safe check is left and the checking stops there.');
    expect(r?.guard).toEqual({ piece: 'queen', square: 'f3' });
  });
  it('the same board without the queen on f3: nothing guards the block, so it is not said', () => {
    expect(checksRunOut('r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B4/P1P2PK1/R2Q1RN1 b - - 0 20', 'w')).toBeNull();
  });
  it('not said for a side that is not behind', () => {
    expect(checksRunOut('r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/5Q2/P1P2PK1/R4RN1 b - - 1 20', 'w')).toBeNull();
    expect(checksRunOut('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'w')).toBeNull();
  });
});
