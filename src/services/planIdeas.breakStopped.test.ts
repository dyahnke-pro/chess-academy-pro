// "…b6 stops c5" (mirror of -FRuDd_oXz4 #205): a pawn move that newly guards the
// square of the other side's lever names the break, not a minor piece that
// could also use the square.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { stepDoes } from './planIdeas';

// The game after 10.c4: Black plays …b6.
const FEN = 'r1bq1rk1/ppp2ppp/3p1nn1/3Pp3/2P1P3/3B1N1P/P1P2PP1/R1BQ1RK1 b - - 0 10';

describe('a pawn move that stops their break', () => {
  it('…b6 is read as stopping the c5 lever against d6', () => {
    const c = new Chess(FEN);
    const m = c.move('b6');
    const does = stepDoes(FEN, m, c.fen(), 'b');
    const d = does.find((x) => x.k === 'denies');
    expect(d).toMatchObject({ k: 'denies', square: 'c5', piece: 'p', lever: 'd6' });
    expect(does.filter((x) => x.k === 'denies').length).toBe(1);
  });
  it('a pawn move that only takes a square from a bishop still says so', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Bc4: …h6 takes g5 from the knight.
    const f = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
    const c = new Chess(f); const m = c.move('h6');
    expect(stepDoes(f, m, c.fen(), 'b').find((x) => x.k === 'denies')).toMatchObject({ square: 'g5', piece: 'n' });
  });
});
