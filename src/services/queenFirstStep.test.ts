import { describe, it, expect } from 'vitest';
import { queenFirstStep } from './queenFirstStep';
import { renderQueenFirstStep } from './teachingSentence';

// mirror PmStO-m1Eu4 #44: the board after Rd1, Black plays …Qc7
const REAL = 'r1bq1rk1/pp1nbppp/3ppn2/1B6/P2QP3/2N2N2/1PP2PPP/R1BR2K1 b - - 2 9';

describe('queenFirstStep', () => {
  it('reads …Qc7: off the back rank to a safe square, clears d8 for the f8 rook, steps off the d-file of their d1 rook', () => {
    const q = queenFirstStep(REAL, 'Qc7');
    expect(q).toEqual({ side: 'b', from: 'd8', to: 'c7', rook: 'f8', fileRook: 'd1' });
    expect(renderQueenFirstStep({ mine: true, subject: '…Qc7', ...q! })).toBe('…Qc7 brings your queen off the back rank to c7, a square no piece of theirs hits: it clears d8 for your rook on f8, and it steps off the d-file, where their rook on d1 stands.');
  });
  it('is silent on a queen move that is not its first step, and on a step to a hit square', () => {
    // the queen already off d8
    expect(queenFirstStep('r1b2rk1/ppqnbppp/3ppn2/1B6/P2QP3/2N2N2/1PP2PPP/R1BR2K1 b - - 3 10', 'Qb8')).toBeNull();
    // a square their piece hits (b6, hit by the queen on d4)
    expect(queenFirstStep(REAL, 'Qb6')).toBeNull();
    // a knight move
    expect(queenFirstStep(REAL, 'Nc5')).toBeNull();
  });
});
