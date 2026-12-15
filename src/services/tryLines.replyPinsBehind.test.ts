// THE TRY WALKS INTO A PIN (mirror -FRuDd_oXz4 #287): Ke2 steps the king onto
// the diagonal behind its own queen, and …Bg4 pins the queen to it. The old
// sentence leaned on the depth-12 line Ke2 …Bg4 Qxg4 …Rxg4 ("they win your
// queen on g4"); the depth-18 read has Ke2 …Bg4 h6 — the queen is not taken in
// the first moves, but the pin stands on the board after …Bg4 in both.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

const FEN = 'r1b3k1/p1p2ppp/3p4/2pP2rP/2P1Pp1q/3B1Q2/P1P2P2/R3RKN1 w - - 6 23';
const BEST: [number, string[]] = [-230, ['e4e5', 'c8g4', 'f3g2', 'h4h5', 'd3e4', 'f4f3', 'g1f3', 'g4h3']];
const PIN = 'If Ke2, …Bg4 pins your queen on f3 to your king.';

describe('the reply pins a piece to the piece the try moved', () => {
  it('depth 18: Ke2 …Bg4 h6 …Qxh6 — the pin is said', () => {
    expect(said(FEN, [BEST, [-474, ['f1e2', 'c8g4', 'h5h6', 'h4h6', 'a1b1', 'h6f6', 'b1b7', 'f6d8']]])).toContain(PIN);
  });
  it('depth 12 (Ke2 …Bg4 Qxg4 …Rxg4): the same pin', () => {
    expect(said(FEN, [BEST, [-600, ['f1e2', 'c8g4', 'f3g4', 'g5g4', 'g1f3', 'h4h5']]])).toContain(PIN);
  });
  it('control: a king move off the diagonal (Ke1→ no, Kg2 is illegal; a rook move instead) says no pin', () => {
    const t = said(FEN, [BEST, [-255, ['a1b1', 'h4h2', 'f1e2', 'c8g4', 'f3g4', 'g5g4', 'g1f3', 'h2h5']]]);
    expect(t.some((x) => / pins /.test(x) && /^If Rab1,/.test(x))).toBe(false);
  });
  it('control: the reply is not a pinning move (Ke2 …Qh2) — nothing about a pin', () => {
    expect(said(FEN, [BEST, [-300, ['f1e2', 'h4h2', 'e1f1']]]).some((x) => /pins your queen/.test(x))).toBe(false);
  });
});
