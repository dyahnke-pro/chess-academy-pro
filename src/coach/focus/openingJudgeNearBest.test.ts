import { describe, it, expect } from 'vitest';
import { judgeOpeningMove, NO_OPENING_JUDGE } from './openingJudge';

// Hand walk 2026-12-17 L4: 1.e4 d5 2.Nf3 dxe4 3.Ng5 e5 4.d3 Be7 5.a3 Bxg5
// 6.dxe4 Bh6 7.Nc3 Qh4 8.Nd5 — Stockfish 17 d14: Nd5 −328, g3 −399, Bc4 −412.
// Learn said "One move per piece — bring out a new one." on the best move.
const FEN = 'rnb1k1nr/ppp2ppp/7b/4p3/4P2q/P1N5/1PP2PPP/R1BQKB1R w KQkq - 3 8';
const LINES = [
  { moves: ['c3d5', 'h4d8'], evaluation: -328, mate: null },
  { moves: ['g2g3', 'h4e7'], evaluation: -399, mate: null },
  { moves: ['f1c4', 'c7c6'], evaluation: -412, mate: null },
];

describe('the develop rule never scolds the best move', () => {
  it('8.Nd5, the engine\'s best, breaks no rule', () => {
    const r = judgeOpeningMove(FEN, 'Nd5', NO_OPENING_JUDGE, LINES);
    expect(r.verdicts.filter((v) => v.outcome === 'broken')).toEqual([]);
  });
  it('the same second knight move still breaks it when the read is worse for it', () => {
    const worse = [LINES[1], LINES[2], { moves: ['c3d5'], evaluation: -480, mate: null }];
    const r = judgeOpeningMove(FEN, 'Nd5', NO_OPENING_JUDGE, worse);
    expect(r.verdicts.some((v) => v.outcome === 'broken' && v.tag === 'neglected-development')).toBe(true);
  });
});
