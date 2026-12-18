// Mirror build 9, -FRuDd_oXz4 #39, said at Kh2: the engine line after it runs
// …Nh5 g3, and g3 works only because the king on h2 guards h3.
import { describe, it, expect } from 'vitest';
import { readBoardAll } from './boardComputers';

const HISTORY = ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'd4', 'Bb4', 'd5', 'Ne7', 'Bd3', 'd6', 'O-O', 'Bxc3', 'bxc3', 'Ng6', 'h3', 'O-O', 'c4', 'b6', 'Be3', 'Qe7'];

describe('orderPrepared — the answer the move readies, said at the move', () => {
  it('Kh2 gets g3 ready to meet …Nh5 (the engine line after Kh2: …Nh5 g3)', () => {
    const words = { fenBefore: 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PP1/R2Q1RK1 w - - 2 12', san: 'Kh2', moverIsStudent: true, tense: 'past', namesPlayedMove: true } as never;
    const after = [{ rank: 1, evaluation: -12, mate: null, moves: ['f6h5', 'g2g3', 'h5f6', 'd1e2'] }];
    const out = readBoardAll('orderPrepared', { words, history: HISTORY, after }).map((f) => f.text);
    expect(out).toContain('Kh2 gets g3 ready to meet …Nh5: g3 would keep their knight out of f4, because from h2 your king now guards your pawn on h3. With the king still on g1, …Bxh3 would take that pawn with nothing guarding it.');
  });
  it('control: a line where their reply is not met by such a push says nothing of it', () => {
    const words = { fenBefore: 'r1b2rk1/p1p1qppp/1p1p1nn1/3Pp3/2P1P3/3BBN1P/P1P2PP1/R2Q1RK1 w - - 2 12', san: 'Kh2', moverIsStudent: true, tense: 'past', namesPlayedMove: true } as never;
    const after = [{ rank: 1, evaluation: -25, mate: null, moves: ['f6d7', 'a1b1', 'd7c5', 'f3g1'] }];
    const out = readBoardAll('orderPrepared', { words, history: HISTORY, after }).map((f) => f.text);
    expect(out.join(' ')).not.toMatch(/ready to meet/);
  });
});
