// Builder 16, video 6si_sctYAS0: verdict words that outrun a shallow read.
import { describe, it, expect } from 'vitest';
import { whyNotMove } from './whyNotMove';
import type { WeighRead } from './weighedMoves';

const rd = (evaluation: number, moves: string): WeighRead => ({ evaluation, mate: null, moves: moves.split(' ') });
const kinds = (fen: string, reads: WeighRead[], san: string): string[] => whyNotMove({ fen, student: 'w', rating: 1500, reads, played: null, priorMove: null })
  .filter((w) => w.san === san).map((w) => (w as { reason?: { kind?: string } }).reason?.kind ?? '');

describe('#4 a check whose attack wins material after the king steps does not "only chase"', () => {
  it('Ba3+ …Kd8 Ne6+ and Nxf8: the attack wins the bishop (the bench read of the game board)', () => {
    const fen = 'r4b1r/p3k1pp/1qn1pn2/6N1/2pP4/8/2P2PPP/RNBQR1K1 w - - 4 16';
    const reads = [rd(680, 'e1e6 e7d7 d4d5 b6c7 d5c6 d7c8 b1d2 f8c5'), rd(586, 'c1a3 e7d8 g5e6 d8e8 e6f8 e8f7 b1d2 a8e8'), rd(564, 'd4d5 c6d8 c1a3 e7e8 g5e6 e8f7'), rd(528, 'b1d2 b6b5 g5e6 e7f7')];
    expect(kinds(fen, reads, 'Ba3+')).not.toContain('king-runs');
  });
  it('control: a rook check that wins nothing still only chases', () => {
    const fen = '4k3/8/8/8/8/8/8/R3K3 w - - 0 1';
    const reads = [rd(600, 'e1d2 e8d7 a1a7'), rd(530, 'a1a8 e8d7 e1d2')];
    expect(kinds(fen, reads, 'Ra8+')).toContain('king-runs');
  });
});

import { readBoardAll } from './boardComputers';

describe('#3 "bring your pieces out first" is not said where the engine wins by another plan', () => {
  // The game of 6si_sctYAS0 to the board before d5 (White: Nb1 and Bc1 at home).
  const GAME = ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'Nf3', 'Nc6', 'Bd3', 'c4', 'Be2', 'b5', 'b3', 'Qb6', 'a4', 'Ba6', 'axb5', 'Bxb5', 'bxc4', 'Bxc4', 'Bxc4', 'dxc4', 'O-O', 'f6', 'exf6', 'Nxf6', 'Re1', 'Kf7', 'Ng5+', 'Ke7', 'Rxe6+', 'Kd7'];
  const kinds = (lines: Array<{ evaluation: number; mate: number | null; moves: string[] }> | null): string[] =>
    readBoardAll('yourHabit', { history: GAME, student: 'w', sound: null, lines }).map((f) => f.claims[0]);
  it('d5 at +6.92 (depth 20): the develop habit is held', () => {
    const lines = [{ evaluation: 692, mate: null, moves: ['d4d5', 'b6d4'] }, { evaluation: 594, mate: null, moves: ['b1c3'] }];
    expect(kinds(lines)).not.toContain('habit:your:undeveloped');
  });
  it('control: with no read, the habit is said', () => {
    expect(kinds(null)).toContain('habit:your:undeveloped');
  });
  it('control: winning, but the best move IS a development (Nc3 on top) — said', () => {
    expect(kinds([{ evaluation: 692, mate: null, moves: ['b1c3'] }])).toContain('habit:your:undeveloped');
  });
  it('control: a level read — said', () => {
    expect(kinds([{ evaluation: 40, mate: null, moves: ['d4d5'] }])).toContain('habit:your:undeveloped');
  });
});

describe('#4b a check that gains the move (the next move hits the queen) does not "only chase"', () => {
  it('Ba3+ …Kd7 Bc5: the bishop then hits the queen on b6', () => {
    const fen = 'r4b1r/p3k1pp/1qn1pn2/6N1/2pP4/8/2P2PPP/RNBQR1K1 w - - 4 16';
    const reads = [rd(678, 'e1e6 e7d7 d4d5 b6c7'), rd(570, 'c1a3 e7d7 a3c5 b6b8 b1a3'), rd(556, 'b1d2 b6b5 g5e6 e7f7')];
    expect(kinds(fen, reads, 'Ba3+')).not.toContain('king-runs');
  });
});
