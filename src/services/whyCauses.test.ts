// THE WIRING SWEEP (2026-12-18): every board-cause reader reaches the why unit
// with its contrast and its proof. Each board below was `no-cause` (or a
// different, softer cause) before the readers were wired: the test fails on
// the old code because the old unit carries no `board` reader.
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { decisionWhy, correctionWhy, reviewDecisionText, reviewCorrectionText } from './whyUnit';
import { boardCauses, pastOf, NO_BOARD_CONTEXT } from './whyCauses';
import { WHY_BOARDS } from './whyCauses.boards';

const legal = (fen: string, line: readonly string[]): boolean => {
  const c = new Chess(fen);
  return line.every((u) => { try { return !!c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return false; } });
};
const san = (fen: string, u: string): string => new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;

describe('every reader, on its own board, as a decision', () => {
  for (const b of WHY_BOARDS) {
    it(`${b.name}: ${b.reader}`, () => {
      expect(legal(b.fen, b.good)).toBe(true);
      expect(legal(b.fen, b.other)).toBe(true);
      expect(boardCauses(b.fen, b.good, b.other, null, NO_BOARD_CONTEXT)[0]?.reader).toBe(b.reader);
      const r = decisionWhy({ fenBefore: b.fen, playedSan: san(b.fen, b.good[0]), bar: { rating: 1200, conversion: 'grey' }, lines: [{ evaluation: 0, moves: b.good }, { evaluation: 0, moves: b.other }], prior: null });
      const u = r.unit!;
      expect(u.cause.board?.reader).toBe(b.reader);
      expect(u.contrast).toEqual({ san: san(b.fen, b.other[0]), role: 'human' });
      expect(u.proof.uci).toEqual([b.good[0]]);
      const text = (r as { text: string }).text;
      expect(text).toContain(`${u.contrast.san} would ${u.cause.board!.failsWould}`);
      // No counts as a reason: no number but a square's rank.
      expect(text.replace(/[a-h][1-8]/g, '')).not.toMatch(/\d/);
      expect(reviewDecisionText(u)).toContain(pastOf(u.cause.board!.job));
    });
  }
});

describe('the same cause as a correction: the played move is the other one', () => {
  for (const b of WHY_BOARDS) {
    it(`${b.name}: Learn says the failure, the contrast says how the better move does it`, () => {
      const r = correctionWhy({ fenBefore: b.fen, playedSan: san(b.fen, b.other[0]), bestSan: san(b.fen, b.good[0]), replyLineUci: b.other.slice(1), bestLineUci: b.good, namedSquares: [], costCp: null, standing: null, computedCause: null, context: NO_BOARD_CONTEXT });
      const u = r.unit!;
      expect(u.cause.board?.reader).toBe(b.reader);
      const text = (r as { text: string }).text;
      expect(text).toMatch(new RegExp(`^Your move ${u.cause.board!.failsPast.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
      if (u.cause.board!.mechanism) {
        expect(r.contrast?.kind).toBe('job');
        expect(text).toContain(`The better move ${u.cause.board!.job}.`);
        expect(reviewCorrectionText({ unit: u, contrast: r.contrast }, 'mistake')).toContain(`${u.contrast.san} was the better move: it ${u.cause.board!.job}`);
      } else {
        expect(r.contrast).toBeNull();
      }
    });
  }
});

describe('a board cause never outranks what the line proves', () => {
  it('a settled pawn on the line beats any board reader', () => {
    // 1.d4 e5: dxe5 wins the pawn; Nf3 develops a knight. Material leads.
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2';
    const r = decisionWhy({ fenBefore: fen, playedSan: 'dxe5', bar: { rating: 1200, conversion: 'grey' }, lines: [{ evaluation: 0, moves: ['d4e5', 'b8c6', 'g1f3'] }, { evaluation: 0, moves: ['g1f3', 'e5d4', 'd1d4'] }], prior: null });
    expect(r.unit?.cause.kind).toBe('material');
  });
});
