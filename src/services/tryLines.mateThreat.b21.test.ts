// Builder 21 (video 1671V8LrEwk ply 45, mirror #59): a try that sets up mate is
// read as a mate threat, never as "threatens nothing serious".
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';
import type { WeighRead } from './weighedMoves';

const said = (fen: string, reads: WeighRead[], uci: string): string[] => tryLines({ fen, reads, rating: DEFAULT_STUDENT_RATING, played: null })
  .filter((t) => t.uci === uci).map((t) => renderTryLine(t, 'b', 0) ?? '');

// After …Rfe8: Ng5 threatens Qxh7+ …Kf8 Qh8#; …g6 stops it.
const FEN = 'r3r1k1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 w - - 1 23';
const READS: WeighRead[] = [
  { evaluation: -496, mate: null, moves: ['f3g5', 'g7g6', 'e1d1', 'c3f6'] },
  { evaluation: -539, mate: null, moves: ['e1d1', 'c3f6', 'd1d4', 'g7g6'] },
  { evaluation: -558, mate: null, moves: ['e1c1', 'c3f6', 'h2h4', 'h7h6'] },
];

describe('a mate threat is read as a mate', () => {
  it('Ng5: they threaten mate, and …g6 stops it', () => {
    const t = said(FEN, READS, 'f3g5');
    expect(t.some((x) => /threatens nothing serious/.test(x))).toBe(false);
    expect(t.some((x) => /mate/.test(x) && /Qxh7\+ …Kf8 Qh8#/.test(x) && /…g6/.test(x))).toBe(true);
  });
  it('control: …Qe7 hitting e4 is still no threat (1671V8LrEwk ply 14)', () => {
    const fen = 'r1bqk2r/pppp1ppp/2n2n2/8/1bBPP3/5N2/PP1B1PPP/RN1QK2R b KQkq - 2 7';
    const reads: WeighRead[] = [
      { evaluation: 4, mate: null, moves: ['f6e4', 'd2b4', 'c6b4', 'c4f7'] },
      { evaluation: 4, mate: null, moves: ['b4d2', 'b1d2', 'd7d5', 'e4d5'] },
      { evaluation: 60, mate: null, moves: ['d8e7', 'e1g1', 'b4d2', 'b1d2'] },
    ];
    const t = said(fen, reads, 'd8e7');
    expect(t.some((x) => /mate/.test(x))).toBe(false);
  });
});

// Builder 21 (video 1671V8LrEwk ply 15, mirror #70/#71): material the engine
// does not bear out is still coming back — Bxb4 …Nxb4 Bxf7+ …Kxf7 and Qb3+
// takes the knight on b4 back; not "you come out two pawns' worth up".
describe('material is said as won only where the engine bears it out', () => {
  it('Bxb4: no "come out up" at …Kxf7 on a level read', () => {
    const fen = 'r1bqk2r/pppp1ppp/2n5/8/1bBPn3/5N2/PP1B1PPP/RN1QK2R w KQkq - 0 8';
    const reads: WeighRead[] = [
      { evaluation: -2, mate: null, moves: ['d2b4', 'c6b4', 'c4f7', 'e8f7', 'd1b3', 'f7e8', 'e1g1', 'a7a5'] },
      { evaluation: -37, mate: null, moves: ['c4f7', 'e8f7', 'd1b3', 'd7d5', 'd2b4', 'h8e8', 'e1g1', 'a7a5'] },
      { evaluation: -50, mate: null, moves: ['d4d5', 'e4d2', 'b1d2', 'c6b8', 'e1g1', 'e8g8', 'a2a3', 'b4e7'] },
    ];
    const t = said(fen, reads, 'd2b4');
    expect(t.some((x) => /come out .* up|still .* up/.test(x))).toBe(false);
  });
  it('control: a knight won on a winning read is still said', () => {
    const fen = '3qk3/8/8/8/3N4/8/6PP/4K3 b - - 0 1';
    const reads: WeighRead[] = [
      { evaluation: -900, mate: null, moves: ['d8d4', 'e1e2', 'e8d7', 'e2f3', 'd7e6', 'h2h4'] },
      { evaluation: -10, mate: null, moves: ['e8d7', 'd4f5', 'd7e6', 'f5g3'] },
    ];
    expect(said(fen, reads, 'd8d4')).toContain('If …Qxd4, you win their knight on d4.');
  });
});
