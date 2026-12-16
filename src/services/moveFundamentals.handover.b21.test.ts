// Builder 21 (video 1671V8LrEwk ply 36, mirror #56): …c6 takes over the guard of
// d5 from the bishop on e6 — its own fact, beside the center fact.
import { describe, it, expect } from 'vitest';
import { computeMoveFundamentals } from './moveFundamentals';

describe('a pawn takes over a guard', () => {
  it('…c6 frees the bishop on e6 from guarding d5', () => {
    const fs = computeMoveFundamentals('r4rk1/p1p2ppp/1p2bq2/nQ1p4/8/P1P2N2/5PPP/1R2RBK1 b - - 3 18', 'c6', 'black');
    const h = fs.find((f) => f.id === 'guard-handover');
    expect(h?.led).toBe('takes over the guard of your pawn on d5 from your bishop on e6, so the bishop is no longer tied to it');
    expect(fs.some((f) => f.id === 'center')).toBe(true);
  });
  it('control: …b6 (the a7 pawn already guarded b6) hands nothing over', () => {
    const fs = computeMoveFundamentals('r4rk1/ppp2ppp/2n1bq2/3p4/8/P1P2N2/5PPP/1R1QRBK1 b - - 5 16', 'b6', 'black');
    expect(fs.some((f) => f.id === 'guard-handover')).toBe(false);
  });
});
