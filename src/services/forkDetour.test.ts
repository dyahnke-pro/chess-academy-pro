// THE WAY ROUND A FORK (`forkDetour`, bot B, video 6 PmStO #66). The fan reads
// are the bench's (data/danya-build-benchmark-r8/try-reads-extra.jsonl).
import { describe, it, expect } from 'vitest';
import { forkDetours } from './forkDetour';
import { readBoardAll } from './boardComputers';
import type { WeighRead } from './weighedMoves';

const W = (evaluation: number, moves: string): WeighRead => ({ evaluation, mate: null, moves: moves.split(' ') });
const F = 'r1b2rk1/2qnbppp/pp1ppn2/8/P2QP3/2N2N1P/1PP2PP1/R1BR1BK1 w - - 0 12';
const FAN: WeighRead[] = [
  W(39, 'f3d2 d7e5 d2b3'),
  W(16, 'c1e3 c8b7 f3d2 d7c5 b2b4'),
  W(0, 'c1g5 c8b7 g5h4 f8d8 h4g3 d7c5 f3d2 h7h6 f2f3 c7c6'),
  W(-21, 'c1d2 c8b7'),
  W(-389, 'c1f4 e6e5 d4d2 e5f4 f3d4 g7g6 d2f4 c8b7 d4f5 g6f5'),
];

describe('forkDetour', () => {
  it('Bg5 goes round to g3 by h4: Bf4 at once runs into …e5, hitting it and the queen on d4', () => {
    const x = forkDetours(F, FAN);
    expect(x).toHaveLength(1);
    expect(x[0]).toMatchObject({ san: 'Bg5', route: ['g5', 'h4', 'g3'], direct: { san: 'Bf4', square: 'f4' }, push: { san: 'e5', square: 'e5' }, second: { piece: 'q', square: 'd4' } });
    const f = readBoardAll('forkDetour', { fen: F, student: 'b', reads: FAN });
    expect(f.map((y) => y.text)).toEqual(['Bg5 takes their bishop the long way, to g3 by way of h4: Bf4 at once runs into …e5, which hits it and their queen on d4 together.']);
  });
  it('silent when the direct square is not lost, or nothing forks it', () => {
    const fair = FAN.map((r) => (r.moves[0] === 'c1f4' ? W(-30, 'c1f4 c8b7 f3d2') : r));
    expect(forkDetours(F, fair)).toEqual([]);
    // the queen gone from d4 (on e3): …e5 hits the bishop alone — no fork
    const F2 = 'r1b2rk1/2qnbppp/pp1ppn2/8/P3P3/2N1QN1P/1PP2PP1/R1BR1BK1 w - - 0 12';
    expect(forkDetours(F2, [W(10, 'c1g5 c8b7 g5h4 f8d8 h4g3'), W(-250, 'c1f4 e6e5 f4g5')])).toEqual([]);
  });
});
