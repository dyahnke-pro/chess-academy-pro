// The whole balance of a level board (mirror -FRuDd_oXz4 #202): the bishop
// pair (and the space, where the one space rule gives it) against the damaged pawns.
import { describe, it, expect } from 'vitest';
import { verdictWithReasons, reasonClauses } from './verdictWithReasons';

const clauses = (fen: string, evalCp: number, student: 'w' | 'b' = 'w'): string[] => {
  const v = verdictWithReasons({ fen, evalCp, mate: null, lines: null, student, lastMove: null, said: new Set() });
  return v ? reasonClauses(v) : [];
};

describe('a level board weighed in full', () => {
  it('the game board before 9.h3: the pair that waits, against the doubled c-pawns', () => {
    const c = clauses('r1bqk2r/ppp2ppp/3p1nn1/3Pp3/4P3/2PB1N2/P1P2PPP/R1BQ1RK1 w kq - 1 9', 10);
    expect(c).toContain('you have the bishop pair, which waits for the locked centre to open');
    expect(c).toContain('your pawns are doubled on the c-file and your pawn on a2 stands alone, a damaged structure');
  });
  it('the same balance once they have castled', () => {
    expect(clauses('r1bq1rk1/ppp2ppp/3p1nn1/3Pp3/4P3/2PB1N1P/P1P2PP1/R1BQ1RK1 b - - 0 10', 10)).toEqual([
      'you have the bishop pair, which waits for the locked centre to open',
      'your pawns are doubled on the c-file and your pawn on a2 stands alone, a damaged structure',
    ]);
  });
  it('from their seat the words turn round', () => {
    expect(clauses('r1bq1rk1/ppp2ppp/3p1nn1/3Pp3/4P3/2PB1N1P/P1P2PP1/R1BQ1RK1 b - - 0 10', 10, 'b')).toEqual([
      'their pawns are doubled on the c-file and their pawn on a2 stands alone, a damaged structure',
      'they have the bishop pair, which waits for the locked centre to open',
    ]);
  });
  it('no doubled pawns, no structure reason: the level board keeps its even count', () => {
    const c = clauses('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 10);
    expect(c.some((x) => /damaged structure|bishop pair, which waits/.test(x))).toBe(false);
  });
  it('the pair that waits is never the reason a side is better', () => {
    // same structure without the doubled pawns (b-pawn back on b2), White half a pawn up
    const c = clauses('r1bq1rk1/ppp2ppp/3p1nn1/3Pp3/4P3/3B1N1P/PPP2PP1/R1BQ1RK1 b - - 0 10', 80);
    expect(c.some((x) => /which waits/.test(x))).toBe(false);
  });
});
