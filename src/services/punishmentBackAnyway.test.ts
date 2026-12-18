import { describe, it, expect } from 'vitest';
import { punishmentOf } from './inaccuracyCall';

// Hand walk 2026-12-17 R5: 1.e4 d5 2.Nf3 dxe4 3.Ng5 e5 4.d3 Be7 5.a3??
// Stockfish 17 d16: …Bxg5 Bxg5 …Qxg5 dxe4 — White retakes the e4 pawn that
// stood en prise to d3 before a3. Review said "Your a3 let them win a piece
// for a pawn"; a3 cost the knight for nothing.
describe('punishmentOf: a pawn won back anyway is not a price paid', () => {
  it('5.a3 lets them take the knight, not "a piece for a pawn"', () => {
    const fen = 'rnbqk1nr/ppp1bppp/8/4p1N1/4p3/3P4/PPP2PPP/RNBQKB1R w KQkq - 1 5';
    const reply = 'e7g5 c1g5 d8g5 d3e4 c8g4 f2f3 g4c8 b1c3'.split(' ');
    const p = punishmentOf(fen, 'a3', reply, 'white');
    expect(p?.why).toBe('take your knight on g5');
  });
});
