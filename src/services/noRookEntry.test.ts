// NO WAY IN FOR THE ROOKS (`noRookEntry`, bot B, video 6 PmStO #340). After
// Re1 (d20 read: −2.78 for White), every d-file square in Black's half is held.
import { describe, it, expect } from 'vitest';
import { noRookEntry } from './noRookEntry';
import { readBoardAll } from './boardComputers';
import type { AnalysisLine } from '../types';

const F = 'bnr3k1/5pp1/1p4p1/1Nb1p3/P3P3/2P4P/5PP1/R2R2K1 w - - 0 28';
const L = (evaluation: number, moves: string): AnalysisLine => ({ rank: 1, evaluation, mate: null, moves: moves.split(' ') });
const words = { fenBefore: F, san: 'Re1', moverIsStudent: false, tense: 'past' as const, namesPlayedMove: true };

describe('noRookEntry', () => {
  it('after Re1 their rooks have no way in: d6, d7 and d8 are covered', () => {
    expect(noRookEntry(F, 'Re1', -278)).toMatchObject({ minors: 'b', files: ['d'], squares: ['d8', 'd7', 'd6'] });
    expect(readBoardAll('noRookEntry', { words, student: 'b', after: [L(-278, 'b8c6 a1d1')] }).map((f) => f.text)).toEqual([
      'After Re1 their rooks still have no way in: your pieces cover d8, d7 and d6 on the open d-file, and that is what lets your two minor pieces outweigh the rook.',
    ]);
  });
  it('silent when the engine has it level, or when an entry square is free (the knight on a6 leaves d7)', () => {
    expect(noRookEntry(F, 'Re1', -40)).toBeNull();
    expect(noRookEntry('b1r3k1/5pp1/np4p1/1Nb1p3/P3P3/2P4P/5PP1/R2R2K1 w - - 0 28', 'Re1', -278)).toBeNull();
    expect(noRookEntry(F, 'Nd6', -48)).toBeNull();
  });
});
