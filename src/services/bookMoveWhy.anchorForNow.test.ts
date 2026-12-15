// The anchor a pawn move makes for a piece (mirror -FRuDd_oXz4 #83: h4 and the
// g5 square for the bishop). "No pawn of theirs can hit it" is said only when
// none ever can; with …f6 or …h6 still on the board it is a post for now.
import { describe, it, expect } from 'vitest';
import { moveJob, MINE } from './bookMoveWhy';
import { NO_FOLLOW } from './exchangeLedger';

describe('the anchor square: for good, or for now', () => {
  const FEN = 'r1b2rk1/p1pnqppp/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15';
  it('h4 with their f- and h-pawns at home: g5 is a post for now, and the pushes that chase it are named', () => {
    const clause = moveJob(FEN, 'h4', 'w', MINE, null, NO_FOLLOW)?.clause ?? '';
    expect(clause).toContain('gives your bishop a post on g5, backed by the pawn: no pawn of theirs hits it yet, but …f6 or …h6 would chase a piece off it, so it is a post for now and not for good');
    expect(clause).not.toContain('no pawn of theirs can hit');
  });
  it('control: without those two pawns no pawn can ever hit g5, and it is an anchor for good', () => {
    const NONE = 'r1b2rk1/p1pnq1p1/1p1p2n1/3Pp3/2P1P3/3BB1PP/P1P2P1K/R2Q1RN1 w - - 3 15';
    const clause = moveJob(NONE, 'h4', 'w', MINE, null, NO_FOLLOW)?.clause ?? '';
    expect(clause).toContain('an anchor on g5, a square no pawn of theirs can hit');
    expect(clause).not.toContain('for now');
  });
});
