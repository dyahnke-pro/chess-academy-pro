// The second target (mirror 26ZXZEiudhA #138): with their isolated pawns on
// f5 and h3 and nothing guarding h3, the weak-pawn plan names both. Control:
// a board whose only other isolani is guarded says no second target.
import { describe, it, expect } from 'vitest';
import { deriveNextPlans } from './nextPlans';

const opts = { namesStudentMoves: true } as Parameters<typeof deriveNextPlans>[2];

describe('the weak-pawn plan names a second unguarded isolani', () => {
  it('f5 and h3 in the rook ending', () => {
    const plans = deriveNextPlans('2r3k1/3Rp3/1p3b1p/5Pp1/1r6/1PP1RP1P/1K6/8 b - - 1 29', 'b', opts);
    const p = plans.find((t) => /weak pawn on f5/.test(t));
    expect(p).toMatch(/Their pawn on h3 is a second target: nothing of theirs guards it\./);
  });
  it('control: the h-pawn guarded by a rook on the third rank is no second target', () => {
    const plans = deriveNextPlans('2r3k1/3Rp3/1p3b1p/5Pp1/1r6/1PP2PRP/1K6/8 b - - 1 29', 'b', opts);
    expect(plans.join(' ')).not.toMatch(/second target/);
  });
});
