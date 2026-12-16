// A move that prepares a pawn push onto a hole says the push fills it
// (video 4 game 1: …Qd6 prepares …e5, and a pawn on e5 removes the weakness
// …d5 left there — no black pawn can ever cover e5).
import { describe, it, expect } from 'vitest';
import { moveJob, MINE } from './bookMoveWhy';
import { NO_FOLLOW } from './exchangeLedger';

describe('the push the move prepares fills a hole', () => {
  it('…Qd6 prepares …e5, filling the e5 hole', () => {
    const fen = 'r1bq2k1/ppp1prb1/2n3pp/3p4/3P4/2PN1N1P/PP3PP1/R1BQK2R b KQ - 3 11';
    const j = moveJob(fen, 'Qd6', 'b', MINE, null, NO_FOLLOW);
    expect(j?.clause).toBe('it prepares e5: after it, your pawn can come to e5 and hold there, filling the hole on e5 that no pawn of yours could cover');
  });
  it('control: with a pawn on f7 that can still cover e6/e5 squares, no hole is said', () => {
    // The f-pawn back on f7: f6 would cover e5, so e5 is no hole.
    const fen = 'r1bq1rk1/ppp1ppb1/2n3pp/3p4/3P4/2PN1N1P/PP3PP1/R1BQK2R b KQ - 3 11';
    const j = moveJob(fen, 'Qd6', 'b', MINE, null, NO_FOLLOW);
    expect(j?.clause ?? '').not.toMatch(/hole/);
  });
});
