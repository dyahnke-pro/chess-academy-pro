// Mirror build 8 (-FRuDd_oXz4) #346: Qc8+ and Rxh6 both trade queens a pawn up, but the rook lands on g4
// instead of h4 — on h4 it hits a loose pawn, on g4 only a guarded one.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

type L = { moves: string[]; cp: number };
const said = (fen: string, lines: L[]): string[] =>
  tryLines({ fen, reads: lines.map((l) => ({ evaluation: l.cp, mate: null, moves: l.moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

const FEN = '5k2/p1p2r2/3pQ1Rp/2pPr3/2P2ppq/7N/P1P2P2/5K1R w - - 4 31';
const BEST: L = { moves: ['g6h6', 'e5e6', 'h6h4', 'e6e4', 'h3g5', 'e4c4', 'g5f7', 'f8f7'], cp: 433 };

describe('the same trade, a worse landing square (#346)', () => {
  it('Qc8+ leaves the rook on g4 instead of h4', () => {
    expect(said(FEN, [BEST, { moves: ['e6c8', 'e5e8', 'c8g4', 'h4g4', 'g6g4', 'e8e4', 'h3g1', 'e4c4'], cp: 288 }]))
      .toContain('Next to Rxh6, Qc8+ leaves your rook on g4 instead of h4: after Rxh6 …Rxe6 Rxh4 the rook on h4 hits their pawn on g4, which nothing guards, while after Qc8+ …Re8 Qxg4 …Qxg4 Rxg4 it hits nothing loose.');
  });
  it('not said when the rook lands on the same square (Rxg4 …Rxe6 Rh4)', () => {
    expect(said(FEN, [BEST, { moves: ['g6g4', 'e5e6', 'g4h4', 'e6e4', 'h4h6', 'e4c4'], cp: 335 }]).some((x) => /instead of/.test(x))).toBe(false);
  });
});
