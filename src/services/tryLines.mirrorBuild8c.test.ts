// Mirror build 8c, -FRuDd_oXz4 #124: the row board read at depth 20 (the
// recording's read) has Rhg1 …Re5 Kh2 — the king goes to h2, not h1.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

type L = { moves: string[]; cp: number };
const said = (fen: string, lines: L[]): string[] =>
  tryLines({ fen, reads: lines.map((l) => ({ evaluation: l.cp, mate: null, moves: l.moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

const FEN = '5rk1/p1p3pp/3p4/2pP3r/2P2p1q/5Q1N/P1P2PK1/R6R w - - 2 25';
const D20: L[] = [
  { moves: ['a1e1', 'f8f5', 'e1e8', 'g8f7', 'h1e1'], cp: 221 },
  { moves: ['h1g1', 'h5e5', 'g2h2', 'f8f5', 'a1e1'], cp: 189 },
  { moves: ['g2f1', 'h5e5', 'a1e1', 'h4f6', 'e1e5'], cp: 162 },
  { moves: ['g2h2', 'f8f6', 'h2g2', 'h5e5', 'a1g1'], cp: 160 },
  { moves: ['a1g1', 'h5e5', 'g2f1', 'h4e7', 'g1g4'], cp: 154 },
];

describe('flight-unused: the king steps elsewhere (#124)', () => {
  it('the row board: Rhg1 frees h1, but the line sends the king to h2', () => {
    expect(said(FEN, D20)).toContain("Rhg1 frees h1 for your king, but the engine's line never uses it: after …Re5, Kh2 takes the king to h2 instead.");
  });
  it('control: the king uses the freed square — not said', () => {
    const lines = D20.map((l, i) => (i === 1 ? { ...l, moves: ['h1g1', 'h5e5', 'g2h1', 'f8f5', 'a1e1'] } : l));
    expect(said(FEN, lines).some((x) => /never uses it/.test(x))).toBe(false);
  });
  it('control: a move that frees no square next to the king — not said', () => {
    expect(said(FEN, D20).some((x) => /^Rag1 frees|^Rae1 frees/.test(x))).toBe(false);
  });
});

describe('flight-unused: the freed square must still be open when the king moves', () => {
  it('…Rff5 Re8+ …Kf7: f8 is covered by the check, so no "never uses it"', () => {
    const fen = '5rk1/p1p3pp/3p4/2pP3r/2P2p1q/5Q1N/P1P2PK1/4R2R b - - 3 25';
    const t = tryLines({ fen, reads: [{ evaluation: -200, mate: null, moves: ['h5e5', 'e1e5', 'd6e5'], earlier: null }, { evaluation: -150, mate: null, moves: ['f8f5', 'e1e8', 'g8f7', 'h1e1'], earlier: null }], rating: DEFAULT_STUDENT_RATING, played: null })
      .map((x) => renderTryLine(x, 'w', 1)).filter((x): x is string => !!x);
    expect(t.some((x) => /never uses it/.test(x))).toBe(false);
  });
});
