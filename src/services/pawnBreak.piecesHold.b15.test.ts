// Mirror build 15, 6si_sctYAS0 #35: axb5 takes a base held by pieces only,
// and b3 still takes the head of the chain after they take back.
import { describe, it, expect } from 'vitest';
import { pawnBreak } from './pawnBreak';

const FEN = 'r3kbnr/p4ppp/bqn1p3/1p1pP3/P1pP4/1P3N2/2P1BPPP/RNBQK2R w KQkq - 1 9';

describe('pawnBreak — a chain base held by pieces only', () => {
  it('axb5: the bishop on a6 and queen on b6 guard b5, and b3 still takes c4', () => {
    const r = pawnBreak(FEN, 'axb5', 'your', null, true);
    expect(r?.text).toContain('Their pawn on b5 had only pieces to guard it, the bishop on a6 and the queen on b6, and pieces hold a pawn chain badly: whichever takes back, your pawn on b3 still takes their pawn on c4, the head of the chain.');
  });
  it('control: a pawn on a6 guards b5 — not said', () => {
    const fen = 'r3kbnr/5ppp/pqn1p3/1p1pP3/P1pP4/1P3N2/2P1BPPP/RNBQK2R w KQkq - 0 9';
    expect(pawnBreak(fen, 'axb5', 'your', null, true)?.text ?? '').not.toContain('only pieces');
  });
});
