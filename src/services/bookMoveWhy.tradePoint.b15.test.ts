// Mirror build 15, 6si_sctYAS0 #124: Ba3 offers the bishop trade, and its
// point rides with it — the bishop on e7 guards d6, the e4 knight's square.
import { describe, expect, it } from 'vitest';
import { moveJob, MINE } from './bookMoveWhy';
import { NO_FOLLOW } from './exchangeLedger';

const FEN = '3rk2r/p3bppp/4p3/nq1nP3/2pPN3/2P5/3NQPPP/R1B2RK1 w k - 5 18';

describe('challengeJob — the trade offer says what the piece guards', () => {
  it('Ba3: the bishop on e7 guards d6, where the knight on e4 wants to go', () => {
    expect(moveJob(FEN, 'Ba3', 'w', MINE, null, NO_FOLLOW)?.clause)
      .toBe('it challenges their bishop on e7, offering to trade bishops: it guards d6, where your knight on e4 would hit their king on e8 and queen on b5');
  });
  it('control: the knight on e4 elsewhere (c5 knight off) — no square named', () => {
    const fen = '3rk2r/p3bppp/4p3/nq1nP3/2pP4/2P5/3NQPPP/R1B2RKN w k - 5 18';
    expect(moveJob(fen, 'Ba3', 'w', MINE, null, NO_FOLLOW)?.clause ?? '').not.toContain('would hit');
  });
});
