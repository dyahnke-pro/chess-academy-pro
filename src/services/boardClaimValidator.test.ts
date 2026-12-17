/**
 * boardClaimValidator — runtime board-fact guard tests.
 *
 * Anchored on the 2026-06-01 production hallucination: an in-game hint
 * said "Black's queen on b6 pins the knight on f3 to your king" on the
 * FEN below. Qb6, Nf3 and the white king on e1 are all real and
 * correctly placed — but b6/f3/e1 are not on one line, so the pin is
 * geometrically impossible. The move (Be2) was sound; the SENTENCE lied.
 * No runtime guard caught it. This file pins (ha) that down.
 */
import { describe, it, expect } from 'vitest';
import {
  validateBoardClaims,
  stripDisprovenSentences,
} from './boardClaimValidator';

// The exact production position (white to move, move 6, French Advance).
const BUG_FEN = 'r1b1kbnr/pp3ppp/1qn1p3/2ppP3/3P4/2P2N2/PP3PPP/RNBQKB1R w KQkq - 3 6';

// Standard start — no knight on a3 (rank 3 is empty), so any "knight on a3"
// prose is provably false here. Used for the coach-answer gate tests.
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('validateBoardClaims — pin geometry', () => {
  it('flags the production hallucination (Qb6 "pins" Nf3 to the king)', () => {
    const r = validateBoardClaims(
      "Black's queen on b6 pins the knight on f3 to your king.",
      BUG_FEN,
    );
    expect(r.ok).toBe(false);
    expect(r.violations.some((v) => v.kind === 'pin-geometry')).toBe(true);
  });

  it('flags the verbatim production sentence (pronoun pinned, conditional)', () => {
    // The exact shape that shipped: "the knight on f3" named earlier, then
    // "the queen on b6 pins it to your king" — "it" = the f3 knight.
    const r = validateBoardClaims(
      "It defends the knight on f3 — that knight is currently hanging since Black's queen on b6 pins it to your king if you castle.",
      BUG_FEN,
    );
    expect(r.violations.some((v) => v.kind === 'pin-geometry')).toBe(true);
  });

  it('does NOT flag a real, collinear pin (Ruy: Bb5 pins Nc6 to Ke8)', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Bb5 — b5/c6/e8 are on one diagonal.
    const ruy = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
    const r = validateBoardClaims(
      'The bishop on b5 pins the knight on c6 to the king on e8.',
      ruy,
    );
    expect(r.ok).toBe(true);
  });

  it('flags a non-slider "pin" (a knight cannot pin along a line)', () => {
    // Knight on f3, queen on b6, king e1 — "knight pins queen" is impossible.
    const r = validateBoardClaims(
      'The knight on f3 pins the queen on b6 to the king on e1.',
      BUG_FEN,
    );
    expect(r.violations.some((v) => v.kind === 'pin-geometry')).toBe(true);
  });

  it('stays silent when squares cannot be resolved (no false positive)', () => {
    const r = validateBoardClaims(
      'Your bishop pins their knight to the queen somewhere on the kingside.',
      BUG_FEN,
    );
    expect(r.ok).toBe(true);
  });
});

describe('validateBoardClaims — piece on square', () => {
  it('flags a piece named on an empty square', () => {
    // f6 is empty in BUG_FEN.
    const r = validateBoardClaims('The knight on f6 defends the king.', BUG_FEN);
    expect(r.violations.some((v) => v.kind === 'piece-on-square')).toBe(true);
  });

  it('flags the wrong piece type on a square', () => {
    // f3 holds a knight, not a bishop.
    const r = validateBoardClaims('The bishop on f3 eyes the centre.', BUG_FEN);
    expect(r.violations.some((v) => v.kind === 'piece-on-square')).toBe(true);
  });

  it('accepts a correct piece-on-square claim', () => {
    // b6 really holds the black queen; c6 a black knight.
    const r = validateBoardClaims('The queen on b6 and the knight on c6 pressure d4.', BUG_FEN);
    expect(r.ok).toBe(true);
  });

  it('flags a wrong-color claim when the color is stated explicitly', () => {
    // b6 holds a BLACK queen; "white queen on b6" is false.
    const r = validateBoardClaims('The white queen on b6 is active.', BUG_FEN);
    expect(r.violations.some((v) => v.kind === 'piece-on-square')).toBe(true);
  });

  it('flags PLURAL + LIST claims per listed square (the Taimanov-bridge leak)', () => {
    // "pawns on e6 and c5" claims BOTH squares — the singular-only pattern
    // let a traded-off c5 pawn ride through in the 2026-07-31 bridge bake.
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const r = validateBoardClaims('Black keeps pawns on e7 and c5 as a wall.', start);
    expect(r.violations.some((v) => v.kind === 'piece-on-square' && v.reason.includes('c5'))).toBe(true);
    // Both squares genuinely occupied → clean.
    const ok = validateBoardClaims('Black keeps pawns on e7 and c7 as a wall.', start);
    expect(ok.violations.some((v) => v.kind === 'piece-on-square')).toBe(false);
  });

  it('does NOT flag piece-on-square claims about a FUTURE position', () => {
    // f6 is empty NOW, but "after ...Nf6" describes a future board — skip.
    const r = validateBoardClaims('After the knight goes to f6, the knight on f6 guards d5.', BUG_FEN);
    // The "after" clause suppresses the present-tense check.
    expect(r.violations.some((v) => v.kind === 'piece-on-square')).toBe(false);
  });

  it('accepts the reversed "f3-knight" phrasing when correct', () => {
    const r = validateBoardClaims('The f3-knight is well placed.', BUG_FEN);
    expect(r.ok).toBe(true);
  });

  it("flags the possessive wrong-color form — \"Black's bishop on f1\" when f1 holds WHITE's", () => {
    // 2026-07-30 Glek prod probe: the spoken narration attributed White's
    // f1-bishop to Black; the possessive 's broke the color capture and the
    // claim degraded to a colorless (true) one.
    const r = validateBoardClaims("Black's bishop on f1 is awkwardly placed.", START_FEN);
    expect(r.violations.some((v) => v.kind === 'piece-on-square' && /white, not black/.test(v.reason))).toBe(true);
  });

  it("accepts the possessive form when the color is right — \"White's bishop on f1\"", () => {
    const r = validateBoardClaims("White's bishop on f1 waits for the fianchetto.", START_FEN);
    expect(r.ok).toBe(true);
  });
});

describe('stripDisprovenSentences', () => {
  it('drops the hallucinated sentence but keeps the sound one', () => {
    const text =
      'Bishop to e2 is the move. The queen on b6 pins the knight on f3 to your king.';
    const { clean, dropped } = stripDisprovenSentences(text, BUG_FEN);
    expect(dropped).toHaveLength(1);
    expect(clean).toContain('Bishop to e2 is the move.');
    expect(clean).not.toContain('pins the knight');
  });

  it('leaves clean prose untouched', () => {
    const text = 'Bishop to e2 develops and unblocks the rook. It defends f3.';
    const { clean, dropped } = stripDisprovenSentences(text, BUG_FEN);
    expect(dropped).toHaveLength(0);
    expect(clean).toBe(text.trim());
  });
});


describe('the object of a past capture is not a present claim (Black walk 2026-10-19, 22.Rxa5)', () => {
  it('keeps "That took the pawn on a5, but the pawn on b6 takes back" on the board after Rxa5', async () => {
    const { stripDisprovenSentences } = await import('./boardClaimValidator');
    const t = 'That took the pawn on a5, but the pawn on b6 takes back — you lose a rook for a pawn.';
    expect(stripDisprovenSentences(t, '6k1/5ppp/1p6/R7/8/8/5PPP/6K1 b - - 0 22').dropped).toHaveLength(0);
    // …and still strips it once the b6 pawn has gone: the present claim is checked.
    expect(stripDisprovenSentences(t, '6k1/5ppp/8/p7/8/8/5PPP/6K1 w - - 0 23').dropped).toHaveLength(1);
    // A present-tense claim about a5 is still adjudicated.
    expect(stripDisprovenSentences('The pawn on a5 is weak.', '6k1/5ppp/1p6/R7/8/8/5PPP/6K1 b - - 0 22').dropped).toHaveLength(1);
  });
});

describe('a square opening its own "X from Y" clause is not one more square of a list (6si_sctYAS0#90)', () => {
  // the board after Bd3 in the Advance French: e5 pawn, bishop f8, knight g8, f6 and d6 empty
  const FEN = 'rnbqkbnr/pp3ppp/4p3/3pP3/3p4/3B1N2/PPP2PPP/RNBQK2R b KQkq - 1 5';
  it('"takes d6 from their bishop on f8 and f6 from their knight on g8" claims no bishop on f6', async () => {
    const { stripDisprovenSentences } = await import('./boardClaimValidator');
    expect(stripDisprovenSentences('Your pawn on e5 takes d6 from their bishop on f8 and f6 from their knight on g8: it clamps their development.', FEN).dropped).toEqual([]);
  });
  it('a real list still claims every square: no bishops on f8 and f6 here', async () => {
    const { stripDisprovenSentences } = await import('./boardClaimValidator');
    expect(stripDisprovenSentences('Their bishops on f8 and f6 cover the dark squares.', FEN).dropped.length).toBe(1);
  });
});

describe('a piece never pins itself: "it" before "pins X" is an earlier piece (1671V8LrEwk#46)', () => {
  // Bb5 played: bishop b5, knight c6, king e8 on one diagonal
  const FEN = 'r3kr2/p1p2ppp/1pn1bq2/1B1p4/8/P1P2N2/5PPP/1R1QR1K1 b - - 1 17';
  it('"Bb5 hits your knight on c6, and it pins your knight on c6 to the king" is not refused', async () => {
    const { stripDisprovenSentences } = await import('./boardClaimValidator');
    expect(stripDisprovenSentences('Bb5 hits your knight on c6, and it pins your knight on c6 to the king.', FEN).dropped).toEqual([]);
  });
  it('a knight said to pin is still refused', async () => {
    const { stripDisprovenSentences } = await import('./boardClaimValidator');
    expect(stripDisprovenSentences('Your knight on c6 pins their bishop on b5 to the queen on d1.', FEN).dropped.length).toBe(1);
  });
});
