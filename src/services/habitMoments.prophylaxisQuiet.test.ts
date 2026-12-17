// The prophylaxis thread is about QUIET moves (mirror v4 26ZXZEiudhA game 0):
// g3 hit the queen on f4, so …h5 only waited — it is no idea taken away.
import { describe, it, expect } from 'vitest';
import { habitMoments } from './habitMoments';

const GAME = ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qd6', 'd4', 'Nf6', 'Nf3', 'Nc6', 'h3', 'a6', 'Bc4', 'e6', 'O-O', 'Be7', 'Bg5', 'O-O', 'a4', 'Rd8', 'Ne2', 'Qb4', 'b3', 'Nd5', 'Bxe7', 'Qxe7', 'Re1', 'Bd7', 'Ng3', 'Qf6', 'Ne4', 'Qh6', 'Nc5', 'b6', 'Nd3', 'Nce7', 'Nde5', 'Be8', 'Bd3', 'f6', 'Ng4', 'Qf4', 'Rxe6', 'f5', 'g3', 'Nc3', 'gxf4', 'Nxd1', 'Nge5', 'Nc3', 'Rxe7', 'Bh5', 'Ng5', 'Nd5', 'Bc4', 'Kf8'];
const thread = (ply: number, fen: string, san: string) => habitMoments({ fenBefore: fen, san, history: GAME.slice(0, ply - 1), student: 'w', before: [], after: [] })
  .filter((m) => m.kind === 'prophylaxis-thread');

describe('prophylaxis thread: a threat is not a stop', () => {
  it('g3 (hits the queen) and Rd7 (hits the knight on d5) are no thread', () => {
    expect(thread(45, 'r2rb1k1/2p1n1pp/pp2R3/3n1p2/P2P1qN1/1P1B1N1P/2P2PP1/R2Q2K1 w - - 0 23', 'g3')).toHaveLength(0);
    expect(thread(57, 'r2r1k2/2p1R1pp/pp6/3nNpNb/P1BP1P2/1P5P/2P2P2/R5K1 w - - 5 29', 'Rd7')).toHaveLength(0);
  });
  it('control: a4 against …b5 after h3 against …Bg4 is the thread', () => {
    const t = thread(19, 'r1b2rk1/1pp1bppp/p1nqpn2/6B1/2BP4/2N2N1P/PPP2PP1/R2Q1RK1 w - - 4 10', 'a4');
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ stops: '…b5', earlierSan: 'h3', earlierStops: '…Bg4' });
  });
});
