// Tied to the pawn (mirror 26ZXZEiudhA #136): after …Rc8, Re3 guards c3 a
// second time — c3 is hit twice (bishop on f6, rook on c8) and guarded twice,
// so the rook cannot leave it. Control: a guard that leaves the pawn guarded
// more often than it is hit ties nothing.
import { describe, it, expect } from 'vitest';
import { moveJob, THEIRS } from './bookMoveWhy';
import { NO_FOLLOW } from './exchangeLedger';

describe('the rook tied to the pawn it guards', () => {
  it('Re3 is tied to c3', () => {
    const j = moveJob('2r3k1/4p3/1p3bpp/3R1P2/1r6/1PP2P1P/1K6/4R3 w - - 1 28', 'Re3', 'w', THEIRS, null, NO_FOLLOW);
    expect(j?.clause).toMatch(/second guard to their pawn on c3.*so their rook is tied to it: if it leaves, the pawn falls/);
  });
  it('control: with your rook on a8, c3 is hit once (the bishop) — no tie', () => {
    const j = moveJob('r5k1/4p3/1p3bpp/3R1P2/1r6/1PP2P1P/1K6/4R3 w - - 1 28', 'Re3', 'w', THEIRS, null, NO_FOLLOW);
    expect(j?.clause ?? '').not.toMatch(/tied/);
  });
});
