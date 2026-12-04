// WHICH OF SEVERAL SOUND MOVES TO PREFER (the ranking block of
// WO-DANYA-BENCH-01, 2026-12-04).
//
// Measured: of the 305 ideas of Danya's the app says without his point, 77
// (25%) are a RANKING — several moves are sound and his teaching is which to
// prefer and why ("Nf3 is more flexible than the other Alapin move", "e6 is
// one tier behind d5 and Nf6"). The app had the candidates and called them
// interchangeable: "Several moves are equally good… Not every move is a big
// decision", which is true and leaves the student still having to pick.
//
// The boards and moves here were found by probing this position once, so the
// suite stays fast; the counts are recomputed independently below so a test
// cannot pass by agreeing with the implementation's own arithmetic.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { mostFlexible, flexOptions } from './flexibleMove';
import { sideToMoveAs } from './threatOut';

/** An Italian-shaped middlegame, both sides' minors still partly home. */
const OPEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 5 5';

/** The good squares the mover's own minors keep after a move — the same
 *  what-if the read takes, computed here from the board. */
function keepsAfter(san: string): number {
  const c = new Chess(OPEN);
  const me = c.turn();
  c.move(san);
  const back = sideToMoveAs(c.fen(), me);
  return back ? flexOptions(back).length : -1;
}

describe('which sound move to prefer', () => {
  it('needs two comparable candidates before there is anything to rank', () => {
    expect(mostFlexible(OPEN, [])).toBeNull();
    expect(mostFlexible(OPEN, ['b3'])).toBeNull();
  });

  it('never invents a ranking from an unplayable candidate', () => {
    expect(mostFlexible(OPEN, ['b3', 'Qh8'])).toBeNull();
    expect(mostFlexible('not a fen', ['b3', 'd3'])).toBeNull();
  });

  /** THE MARGIN IS THE WHOLE POINT. b3 and b4 each leave four good squares
   *  open, so on this criterion they ARE interchangeable and the honest
   *  "several are equally good" line must still speak. A leader asserted on a
   *  tie would be a preference the board does not hold. */
  it('reads nothing when two candidates keep the same amount open', () => {
    expect(keepsAfter('b3')).toBe(keepsAfter('b4'));
    expect(mostFlexible(OPEN, ['b3', 'b4'])).toBeNull();
  });

  it('ranks when the board separates them, and the counts are the board\'s', () => {
    const r = mostFlexible(OPEN, ['b3', 'Bf1']);
    expect(r).toBeTruthy();
    expect(r!.san).toBe('b3');
    expect(r!.next).toBe('Bf1');
    expect(r!.keeps).toBe(keepsAfter('b3'));
    expect(r!.nextKeeps).toBe(keepsAfter('Bf1'));
    expect(r!.keeps).toBeGreaterThan(r!.nextKeeps);
  });

  it('names what the leader keeps and the runner-up gives up', () => {
    const r = mostFlexible(OPEN, ['b3', 'Bf1'])!;
    expect(r.only.length).toBeGreaterThan(0);
    // b3 empties b2 for the dark bishop and opens a3 — Bf1 does neither.
    const squares = r.only.filter((o) => o.kind === 'square').map((o) => o.to);
    expect(squares).toContain('b2');
    expect(squares).toContain('a3');
  });

  /** 🔴 THE DIFFERENCE IS NOT ALWAYS A SQUARE, and the first cut compared only
   *  the minors' squares — so wherever the board separated the candidates on a
   *  PAWN BREAK or a CASTLING RIGHT, `only` came back empty and the sentence
   *  fell back on "it commits to the least". Thin, with the nameable reason
   *  already computed and thrown away at this boundary.
   *
   *  This board is the case, and it is a real chess point rather than a
   *  bookkeeping one: c3 and Nc3 both develop soundly, c3 keeps the d4 break,
   *  and Nc3 puts a knight on the square the c-pawn needs to prepare it. */
  it('names a pawn break the runner-up gives up, not just a square', () => {
    const ITALIAN = 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - - 0 8';
    const r = mostFlexible(ITALIAN, ['Bg5', 'Nc3', 'c3'])!;
    expect(r.san).toBe('c3');
    expect(r.next).toBe('Nc3');
    expect(r.only.map((o) => o.kind)).toContain('break');
    expect(r.only.find((o) => o.kind === 'break')).toMatchObject({ to: 'd4' });
  });

  /** A CHECK OR A CAPTURE IS NOT COMPARABLE ON OPTIONS KEPT, the same
   *  requirement `flexibleMove` makes. It is also what made the first cut
   *  return nothing at all: the what-if board that puts the turn back to the
   *  mover is illegal while their king is in check, so one such candidate
   *  voided the whole ranking instead of stepping out of it. */
  it('steps a committing move out of the comparison rather than voiding it', () => {
    expect(mostFlexible(OPEN, ['b3', 'Bxf7+'])).toBeNull();
    const r = mostFlexible(OPEN, ['b3', 'Bf1', 'Bxf7+']);
    expect(r).toBeTruthy();
    expect(r!.san).toBe('b3');
    expect(r!.next).toBe('Bf1');
  });
});
