import { describe, it, expect } from 'vitest';
import { harmlessAttack, kickFork } from './harmlessCheck';

// A fork whose forker the defender just takes is no fork, so it never turns a
// harmless kick into a "retreat walks into a fork" (danya pairs 358s#119, AtNl#70).
describe('harmlessCheck — a hanging forker is no fork', () => {
  it('…Nd4 kicks Nf3, and …Nc2 after the retreat hangs to Qxc2', () => {
    const fen = '3rbrk1/pp2q1p1/2n1pn1p/2p5/2P5/2N2NP1/PP3P1P/R1Q1RBK1 b - - 6 18';
    expect(kickFork(fen, 'Nd4')).toBeNull();
    const h = harmlessAttack(fen, 'Nd4');
    expect(h?.target).toBe('f3');
    expect(h?.steps).toContain('Ne5');
  });
  it('e6 kicks …Nd7, and e7 after …Nf6 hangs to …Qxe7', () => {
    const fen = 'rnbq1rk1/pp1n1pbp/2p3p1/3pP3/P2N4/2N1BP2/1PPQ2PP/R3KB1R w KQ - 1 11';
    expect(kickFork(fen, 'e6')).toBeNull();
    expect(harmlessAttack(fen, 'e6')?.target).toBe('d7');
  });
});
