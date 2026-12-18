import { describe, it, expect } from 'vitest';
import { stepRun } from './tempoRun';

// Hand walk 2026-12-17 L5: … 10.Rb1 Bd4 11.Nxc7+ Ke7 12.Nxa8 — the knight takes
// the rook and Learn said "you let them off the hook". Stockfish 17 d14:
// g3 −489, Qd2 −569, Qf3 −605; Nxa8 −609 (searchmoves).
const FEN = 'rnb3nr/ppN1kppp/8/4p3/3bP2q/P2Q4/2P2PPP/1R2KB1R w K - 1 12';
const LINES = [
  { moves: ['g2g3'], evaluation: -489, mate: null },
  { moves: ['d3d2'], evaluation: -569, mate: null },
  { moves: ['d3f3'], evaluation: -605, mate: null },
];

describe('tempo run: a capture that keeps a rook is no let-off', () => {
  it('12.Nxa8 ends the run without the let-off line', () => {
    const r = stepRun({ length: 2, longest: 2 }, { fenBefore: FEN, san: 'Nxa8', student: 'w', lines: LINES, seen: new Set() });
    expect(r.ended).not.toBeNull();
    expect(r.ended?.letOff).toBe(false);
  });
  it('a quiet move that drops the forcing best is still a let-off', () => {
    const r = stepRun({ length: 2, longest: 2 }, { fenBefore: FEN, san: 'h3', student: 'w', lines: LINES, seen: new Set() });
    expect(r.ended?.letOff).toBe(true);
  });
});
