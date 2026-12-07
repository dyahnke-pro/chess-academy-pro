// A ROOK BELONGS BEHIND THE PASSER (Danya gold 1671V8LrEwk#63): the passer
// plan names the rook move that puts a rook behind it.
import { describe, it, expect } from 'vitest';
import { deriveNextPlanFacts } from './nextPlans';

describe('the passer plan: a rook behind it', () => {
  it('names …Rad8 / …Rfd8 behind the d5 passer', () => {
    const plan = deriveNextPlanFacts('r4rk1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 b - - 0 22', 'b', { namesStudentMoves: true }).find((p) => p.kind === 'passer');
    expect(plan?.text).toMatch(/A rook belongs behind it: …R[af]d8 puts one there\./);
  });
  it('says nothing of a rook when one is already behind', () => {
    const plan = deriveNextPlanFacts('3r2k1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 b - - 0 22', 'b', { namesStudentMoves: true }).find((p) => p.kind === 'passer');
    expect(plan?.text ?? '').not.toMatch(/rook belongs behind/);
  });
});
