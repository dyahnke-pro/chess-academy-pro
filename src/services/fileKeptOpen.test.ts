// THE FILE KEPT OPEN FOR THE ROOK (`fileKeptOpen`, bot B, video 6 PmStO #183).
// Fan reads: the bench's (data/danya-build-benchmark-r8/try-reads-extra.jsonl).
import { describe, it, expect } from 'vitest';
import { fileKeptOpen } from './fileKeptOpen';
import { readBoardAll } from './boardComputers';
import type { WeighRead } from './weighedMoves';

const W = (evaluation: number, moves: string): WeighRead => ({ evaluation, mate: null, moves: moves.split(' ') });
const F = 'b1r5/4kpp1/1p3np1/1Nb1p3/P3P1P1/2P2P1P/8/3RRK2 b - - 0 32';
const FAN = [W(-287, 'a8b7'), W(-285, 'c8f8'), W(-282, 'c8h8'), W(-271, 'c8g8'), W(-244, 'f6d7 d1d2 a8b7'), W(-244, 'f6h7 e1e2 a8b7'), W(-217, 'f6e8 d1a1'), W(146, 'f6h5 g4h5 g6h5')];
const words = { fenBefore: F, san: 'Nd7', moverIsStudent: true, tense: 'past' as const, namesPlayedMove: true };

describe('fileKeptOpen', () => {
  it('…Nd7 keeps the h-file open: …Nh7 would stand in the way of …Rh8 against h3', () => {
    expect(fileKeptOpen(F, 'Nd7', FAN)).toMatchObject({ blocker: { san: 'Nh7', square: 'h7' }, file: 'h', rook: { san: 'Rh8' }, pawn: 'h3' });
    expect(readBoardAll('fileKeptOpen', { words, reads: FAN }).map((f) => f.text)).toEqual([
      '…Nd7 keeps the h-file open: …Nh7, which the engine rates about the same, would stand in the way of …Rh8 against their pawn on h3.',
    ]);
  });
  it('silent when the rook move onto the file is far from the best, or the blocking move is much worse', () => {
    expect(fileKeptOpen(F, 'Nd7', FAN.map((r) => (r.moves[0] === 'c8h8' ? W(-150, 'c8h8') : r)))).toBeNull();
    expect(fileKeptOpen(F, 'Nd7', FAN.map((r) => (r.moves[0] === 'f6h7' ? W(-150, 'f6h7') : r)))).toBeNull();
    // no pawn of theirs on the h-file: nothing for the rook to hit there
    expect(fileKeptOpen('b1r5/4kpp1/1p3np1/1Nb1p3/P3P1P1/2P2P2/8/3RRK2 b - - 0 32', 'Nd7', FAN)).toBeNull();
  });
});
