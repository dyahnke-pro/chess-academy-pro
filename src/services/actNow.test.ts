// ACT AT ONCE (`actNow`, bot B, video 6 PmStO #339 #341 #342 #343 #350). Reads:
// the bench's d16 review reads (data/danya-build-benchmark-r8/reads-review-d16.jsonl).
import { describe, it, expect } from 'vitest';
import { onlyActiveMove, backingGone } from './actNow';
import { readBoardAll } from './boardComputers';
import type { AnalysisLine } from '../types';

const L = (evaluation: number, moves: string): AnalysisLine => ({ rank: 1, evaluation, mate: null, moves: moves.split(' ') });
const F = 'bnr3k1/5pp1/1p4p1/1Nb1p3/P3P3/2P4P/5PP1/R2R2K1 w - - 0 28';
const BEFORE = [L(-48, 'b5d6 c5d6 d1d6 a8c6'), L(-109, 'b5a7 c8e8 a4a5 b6a5'), L(-164, 'd1d2 a8e4 b5d6 c5d6'), L(-170, 'a4a5 b6a5 b5d6 c5d6')];
const AFTER_RE1 = [L(-278, 'b8c6 a1d1 c6a5 b5a7'), L(-207, 'a8c6 e1d1 g8f8 b5a7')];
const words = (san: string) => ({ fenBefore: F, san, moverIsStudent: false, tense: 'past' as const, namesPlayedMove: true });

describe('actNow', () => {
  it('Nd6 is the one active move: it hits the rook on c8 and the pawn on f7, every other move half a pawn worse', () => {
    expect(onlyActiveMove(F, BEFORE)).toMatchObject({ san: 'Nd6', hits: [{ piece: 'r', square: 'c8' }, { piece: 'p', square: 'f7' }] });
  });
  it('Re1 took the rook off d1, the square Nd6 …Bxd6 needed it to take back from', () => {
    expect(backingGone(F, 'Re1', BEFORE, AFTER_RE1)).toMatchObject({ san: 'Re1', unit: { piece: 'r', from: 'd1', to: 'e1' }, capture: 'Bxd6' });
    const t = readBoardAll('actNow', { words: words('Re1'), student: 'b', before: BEFORE, after: AFTER_RE1 }).map((f) => f.text);
    expect(t).toEqual([
      'Only acting at once keeps it close here: Nd6 hits your rook on c8 and your pawn on f7 together, and the engine rates every other move at least half a pawn worse.',
      'Re1 takes their rook off d1, and Nd6 needed it there to take back after …Bxd6, so now Nd6 would just drop the knight.',
    ]);
  });
  it('silent on a costly move that leaves the rook on d1, and where two moves hold', () => {
    // a5 costs too, but does not touch the rook on d1: the backing stays
    expect(backingGone(F, 'a5', BEFORE, [L(-170, 'b6a5 b5d6 c5d6 d1d6')])).toBeNull();
    // the second-best close behind: no "only" move
    expect(onlyActiveMove(F, [L(-48, 'b5d6 c5d6 d1d6'), L(-80, 'b5a7 c8e8')])).toBeNull();
  });
});
