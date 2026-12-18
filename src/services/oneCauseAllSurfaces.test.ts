// Voice check 2026-12-17, item 5: the chat slip reveal (`discussionPractice`)
// and the puzzle's wrong try (`puzzleTeaching`) called `correctionWhy` with
// `computedCause: null`, so on a positional slip they fell back on the line's
// softer difference ("it would keep both your bishops") where Learn and Review
// say the cause the positional reader proved ("Your last dark-squared bishop
// held d4"). Both now read the one cause (`correctionCauseFromBoard`).
import { describe, it, expect } from 'vitest';
import { buildSlipReveal } from './discussionPractice';
import { refuteWrongTry } from './puzzleTeaching';

// 9.Bxf6 (chesscom-1001055178, the approved reference in mistakeLadder.boards).
const FEN = 'r2qk2r/ppp1bpp1/2n1pn1p/3p2B1/3P4/1P3PP1/P1P2PBP/RN1Q1RK1 w kq - 0 9';
const BEST = ['g5c1', 'f6d7', 'c1b2', 'e7f6', 'f3f4', 'e8g8'];
const REPLY = ['e7f6', 'c2c3', 'c6e7', 'd1d3', 'e8g8', 'b1d2'];
const AFTER = 'r2qk2r/ppp1bpp1/2n1pB1p/3p4/3P4/1P3PP1/P1P2PBP/RN1Q1RK1 b kq - 0 9';

describe('one cause on every surface: Bxf6 gave up the bishop that held d4', { timeout: 30_000 }, () => {
  it('the chat slip reveal says the d4 guard', () => {
    const t = buildSlipReveal({ cpLoss: 120, fenBefore: FEN, fenAfter: AFTER, playedSan: 'Bxf6', moverColor: 'w', bestSan: 'Bc1', bestPvSan: ['Bc1', 'Nd7', 'Bb2', 'Bf6', 'f4', 'O-O'], replyPvUci: REPLY });
    expect(t).toMatch(/dark-squared bishop[^.]*d4|held d4/);
  });

  it('the puzzle wrong try says the d4 guard', async () => {
    const r = await refuteWrongTry({ fenBefore: FEN, wrongSan: 'Bxf6', analyse: async (fen) => (fen.startsWith('r2qk2r/ppp1bpp1/2n1pn1p/3p2B1') ? { moves: BEST, cpWhite: 30 } : { moves: REPLY, cpWhite: -42 }) });
    expect(r?.text ?? '').toMatch(/dark-squared bishop[^.]*d4|held d4/);
  });
});
