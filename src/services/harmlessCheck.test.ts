import { describe, it, expect } from 'vitest';
import { harmlessAttack, kickFork } from './harmlessCheck';

// A fork whose forker the defender just takes is no fork, so it never turns a
// harmless kick into a "retreat walks into a fork" (danya pairs 358s#119, AtNl#70).
describe('harmlessCheck — a hanging forker is no fork', () => {
  it('…Nd4 kicks Nf3, and …Nc2 after the retreat hangs to Qxc2', () => {
    const fen = '3rbrk1/pp2q1p1/2n1pn1p/2p5/2P5/2N2NP1/PP3P1P/R1Q1RBK1 b - - 6 18';
    expect(kickFork(fen, 'Nd4')).toBeNull();
    const h = harmlessAttack(fen, 'Nd4', []);
    expect(h?.target).toBe('f3');
    expect(h?.steps).toContain('Ne5');
  });
  it('e6 kicks …Nd7, and e7 after …Nf6 hangs to …Qxe7', () => {
    const fen = 'rnbq1rk1/pp1n1pbp/2p3p1/3pP3/P2N4/2N1BP2/1PPQ2PP/R3KB1R w KQ - 1 11';
    expect(kickFork(fen, 'e6')).toBeNull();
    expect(harmlessAttack(fen, 'e6', [])?.target).toBe('d7');
  });
});

// A step the engine prices about a pawn below the best answer is not a "safe
// square" (1671V8LrEwk ply 21: after a3, …Bd6 runs into Nde4 and is a pawn
// below …Be7 — depth 18: …Be7 +2.60, …Bd6 +1.59).
describe('harmlessAttack — the safe steps are the ones the engine keeps', () => {
  const fen = 'r1bq1rk1/pppp1ppp/8/8/1bBn4/2N5/PP1N1PPP/R2Q1RK1 w - - 0 11';
  // The bench's depth-12 read of the board after a3 (White-POV cp).
  const replies = [
    { cp: -243, mate: null, moves: ['b4c3', 'b2c3'] },
    { cp: -236, mate: null, moves: ['b4e7'] },
    { cp: -192, mate: null, moves: ['b4c5'] },
    { cp: -183, mate: null, moves: ['b4a5'] },
    { cp: -116, mate: null, moves: ['b4d6', 'd2e4'] },
  ];
  it('a3: …Be7 is offered, …Bd6 (a pawn below) is not', () => {
    const h = harmlessAttack(fen, 'a3', replies);
    expect(h?.target).toBe('b4');
    expect(h?.steps).toContain('Be7');
    expect(h?.steps).not.toContain('Bd6');
  });
  it('control: with no read the board alone decides, and …Bd6 stays', () => {
    expect(harmlessAttack(fen, 'a3', [])?.steps).toContain('Bd6');
  });
  it('control: a step within the margin stays', () => {
    const close = replies.map((l) => (l.moves[0] === 'b4d6' ? { ...l, cp: -200 } : l));
    expect(harmlessAttack(fen, 'a3', close)?.steps).toContain('Bd6');
  });
});
