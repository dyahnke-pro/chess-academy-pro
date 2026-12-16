// Mirror build 15, 6si_sctYAS0 #27: a4 against the base of the …b5/…c4 chain
// is said together with b3, the lever already hitting c4.
import { describe, it, expect } from 'vitest';
import { pawnBreak } from './pawnBreak';

const FEN = 'r1b1kbnr/p4ppp/1qn1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R w KQkq - 1 8';

describe('pawnBreak — the second lever already in place', () => {
  it('a4: b3 already hits c4, so both chain pawns are hit', () => {
    const r = pawnBreak(FEN, 'a4', 'your', null, true);
    expect(r?.text).toContain('Your pawn on b3 already hits their pawn on c4, which the pawn on b5 holds: with a4 both pawns of the chain are hit, and two pawn levers like these take a chain apart.');
  });
  it('control: with the b-pawn still on b2 nothing hits c4 — no second lever said', () => {
    const fen = 'r1b1kbnr/p4ppp/1qn1p3/1p1pP3/2pP4/5N2/PPP1BPPP/RNBQK2R w KQkq - 1 8';
    expect(pawnBreak(fen, 'a4', 'your', null, true)?.text ?? '').not.toContain('two pawn levers');
  });
});
