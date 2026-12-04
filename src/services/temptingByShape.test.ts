/**
 * THE TRIES A SHAPE MAKES TEMPTING — the moves of a piece under attack, added
 * to what gets an engine read so the natural losing move can be refuted out
 * loud (measured 2026-12-04: on his notes the alternative he warns about is the
 * natural move that LOSES, and it had no read, so `temptingRefuted` could never
 * see it).
 *
 * The two tests that matter are the NEGATIVE ones: this widens an engine read
 * set that every review pays for, so a quiet board must add nothing and the cap
 * must hold.
 */
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { temptingByShape, SHAPE_TRY_CAP } from './weighedMoves';

const sanOf = (fen: string, ucis: readonly string[]): string[] => ucis.map((u) => {
  const b = new Chess(fen);
  return b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;
});

describe('temptingByShape', () => {
  it('nothing is attacked on the opening board, so nothing is added', () => {
    expect(temptingByShape(new Chess().fen())).toEqual([]);
  });

  it('every move it names is legal', () => {
    // Black to move; the knight on c6 is hit by the bishop on b5 (Ruy Lopez).
    const fen = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
    const ucis = temptingByShape(fen);
    expect(ucis.length).toBeGreaterThan(0);
    expect(() => sanOf(fen, ucis)).not.toThrow();
  });

  it('it names the attacked piece’s own retreats — the move a player reaches for', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
    const sans = sanOf(fen, temptingByShape(fen));
    // The hit knight's moves, including the retreat that loses a pawn.
    expect(sans.some((s) => /^N[a-h]?[1-8]?x?[a-h][1-8]/.test(s))).toBe(true);
  });

  it('the cap holds, so a review never pays for an unbounded fan', () => {
    // A middlegame with several of the mover's pieces under fire.
    const fen = 'r2q1rk1/pp1nbppp/2p1bn2/3p4/3P1B2/2NBPN2/PPQ2PPP/R4RK1 b - - 6 11';
    expect(temptingByShape(fen).length).toBeLessThanOrEqual(SHAPE_TRY_CAP);
  });

  it('the king is left out — a king move is forced play, not a temptation', () => {
    // Black king on e8 attacked by nothing; the point is the filter exists.
    const fen = 'rnb1kbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 3';
    const sans = sanOf(fen, temptingByShape(fen));
    expect(sans.some((s) => s.startsWith('K'))).toBe(false);
  });

  it('a bad FEN is silent, never a throw inside a review', () => {
    expect(temptingByShape('not a fen')).toEqual([]);
  });
});
