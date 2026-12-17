// THE ROUTE TO PILE ON (`routePileOn`, bot B, video 6 PmStO #168: the engine-true
// version — the engine's line has no mating net, the knight's route piles on e4).
// Line: the bench's d20 read after …Nd7 (data/danya-build-benchmark-r8/reads-extra.jsonl).
import { describe, it, expect } from 'vitest';
import { routePileOn } from './routePileOn';
import { readBoardAll } from './boardComputers';

const F = 'bnr5/4kpp1/1p4p1/1Nb1p3/P3P3/2P4P/5PP1/3RRK2 b - - 5 30';
const LINE = 'e1e2 a8b7 e2d2 d7f6 g2g4 c8b8 f2f3'.split(' ');
const words = { fenBefore: F, san: 'Nd7', moverIsStudent: true, tense: 'past' as const, namesPlayedMove: true };

describe('routePileOn', () => {
  it('…Nd7 is on its way to f6, a second attacker on e4 beside the bishop', () => {
    expect(routePileOn(F, 'Nd7', LINE)).toMatchObject({ to: 'f6', target: { piece: 'p', square: 'e4' }, partner: { piece: 'b', square: 'b7', sameNow: false } });
    expect(readBoardAll('routePileOn', { words, line: LINE }).map((f) => f.text)).toEqual(['…Nd7 is on its way to f6, where your knight joins your bishop against their pawn on e4.']);
  });
  it('silent when the line sends the knight elsewhere or nothing else hits what it reaches', () => {
    expect(routePileOn(F, 'Nd7', 'd1a1 a8b7 a4a5 b6a5 a1a5 c5b6 a5a2'.split(' '))).toBeNull();
    // no bishop on the long diagonal: f6 hits e4 alone
    expect(routePileOn('1nr5/4kpp1/1p4p1/1Nb1p3/P3P3/2P4P/5PP1/3RRK2 b - - 5 30', 'Nd7', 'e1e2 c8c7 e2d2 d7f6 g2g4'.split(' '))).toBeNull();
  });
});
