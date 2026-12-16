// Mirror build 15, 6si_sctYAS0 #130: "checks first — Qc6+" was said where
// Qc6+ …Kf7 throws the win away (d18: Re1 +4.0, Qc6+ +0.6). A check is offered
// only where the engine rates it near the best.
import { describe, it, expect } from 'vitest';
import { readBoardAll } from './boardComputers';
import type { EngineLine } from './engineLineRead';

const FEN = 'r3k2r/p3b1pp/4Qn2/8/2pq4/8/2P2PPP/RNB2RK1 w kq - 1 17';
const L = (moves: string[], cp: number): EngineLine => ({ moves, cp, mate: null });
const texts = (lines: EngineLine[]) => readBoardAll('centralKingDanger', { fen: FEN, student: 'w', namesMoves: true, lines }).map((f) => f.text);

describe('the uncastled king target — checks the engine backs', () => {
  it('Qc6+ far below Re1: not offered as the start', () => {
    const t = texts([L(['f1e1', 'd4d7', 'e6c4'], 400), L(['c1a3', 'd4d7'], 270), L(['e6c6', 'e8f7'], 60)]);
    expect(t.some((x) => /checks first|safe checks? to start/.test(x) && /Qc6\+/.test(x))).toBe(false);
  });
  it('control: Qc6+ the engine\'s best — the check is offered', () => {
    const t = texts([L(['e6c6', 'e8f7'], 450), L(['f1e1', 'd4d7'], 400)]);
    expect(t.some((x) => /Qc6\+/.test(x))).toBe(true);
  });
});
