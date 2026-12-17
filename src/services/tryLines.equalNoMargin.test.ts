// THE 'EQUAL' COMPARE SAYS NO MARGIN (danya v5b-3 F-ply5): the moves the
// weighing read cannot tell apart are said as about equal, never "within a
// fifth of a pawn" — the weighing read is depth 10/12, and two such reads of
// one board differ by that much (Nf3 vs Bb5+ here: 0.12 apart on one d12 run,
// level on another, 0.13–0.25 apart at depth 16–20).
import { describe, it, expect } from 'vitest';
import { Chess, type Move } from 'chess.js';
import { compareReads } from './tryLines';
import { renderTryLine } from './teachingSentence';
import type { WeighRead } from './weighedMoves';
import type { TryLine } from './tryLines';

const uciOf = (m: Move): string => `${m.from}${m.to}${m.promotion ?? ''}`;
function legalOf(fen: string): Map<string, Move> {
  return new Map(new Chess(fen).moves({ verbose: true }).map((m) => [uciOf(m), m]));
}
const read = (uci: string, cp: number): WeighRead => ({ evaluation: cp, mate: null, moves: [uci] });

describe('compare equal: no margin finer than the read', () => {
  it('the row board (…Nf6 after exd5): Nf3 and Bb5+ said about equal, with no margin', () => {
    const fen = 'rnbqkb1r/ppp1pppp/5n2/3P4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 1 3';
    const ranked = [read('g1f3', 71), read('f1b5', 59), read('d2d4', 40), read('c2c4', 20)];
    const out = compareReads(fen, null, ranked, legalOf(fen), 'w').filter((x) => x.claim.kind === 'compare');
    expect(out.length).toBe(1);
    const t = { name: 'Nf3', uci: 'g1f3', piece: 'n', mover: 'w', path: ['Nf3'], pathUci: ['g1f3'], claim: out[0].claim } as unknown as TryLine;
    for (const stem of [0, 1, 2, 3]) {
      const text = renderTryLine(t, 'w', stem);
      expect(text).not.toMatch(/tenth|fifth|of a pawn/);
      expect(text).toMatch(/Nf3 and Bb5\+/);
    }
  });

  it('control: past move 12 the compare is not made at all', () => {
    const fen = '3r2k1/pp4p1/7p/4q3/2P1p1Q1/1P4PK/P6P/5R2 w - - 3 33';
    const ranked = [read('f1f4', 4), read('g4f5', 0), read('g4f4', -7)];
    const out = compareReads(fen, null, ranked, legalOf(fen), 'w').filter((x) => x.claim.kind === 'compare' && 'mode' in x.claim && x.claim.mode === 'equal');
    expect(out).toEqual([]);
  });
});
