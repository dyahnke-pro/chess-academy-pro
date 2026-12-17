// danya v5b (358seoKegqA #339/#340): Rxb7 grabs a pawn, but …Rxb3+ forces the rooks off and their b-pawn runs.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';
import { stemKeyOf } from '../utils/rotateStem';

const read = (moves: string[], evaluation: number) => ({ evaluation, mate: null, moves, earlier: null });
const said = (fen: string, reads: ReturnType<typeof read>[], uci: string) => tryLines({ fen, reads, rating: DEFAULT_STUDENT_RATING, played: null }).filter((t) => t.uci === uci).map((t) => ({ kind: t.claim.kind, text: renderTryLine(t, 'w', stemKeyOf(t.key)) }));
// The bench's depth-12 lines for the row board (White to move).
const FEN = '4k3/1p4p1/1R5p/2P5/p5P1/rP4K1/7P/8 w - - 0 46';
const READS = [
  read(['c5c6', 'b7c6', 'b6a6', 'a3b3', 'g3f4', 'b3b4', 'f4f3', 'c6c5', 'a6a5'], -239),
  read(['b6e6', 'e8d7', 'e6g6', 'a3b3', 'g3f2', 'b3c3', 'g6g7', 'd7c6'], -284),
  read(['g3f4', 'a3b3', 'b6e6', 'e8d7', 'e6g6', 'd7c7', 'h2h4', 'a4a3'], -340),
  read(['b6b7', 'a3b3', 'b7b3', 'a4b3', 'g3f3', 'b3b2', 'f3e2', 'b2b1r'], -544),
];

describe('runs-through', () => {
  it('the row board: after Rxb7 …Rxb3+ Rxb3 …axb3 the b-pawn runs and your king is too far', () => {
    const out = said(FEN, READS, 'b6b7');
    expect(out.find((x) => x.kind === 'runs-through')?.text).toMatch(/the rooks come off and their pawn on b3 (runs through|cannot be stopped)/);
    // "nobody is ahead" is not said of a board where a pawn queens by force.
    expect(out.some((x) => x.kind === 'trades-level')).toBe(false);
  });
  it('control: your king on d3 is inside the square — not said', () => {
    const fen = '4k3/1p4p1/1R5p/2P5/p5P1/rP1K4/7P/8 w - - 0 46';
    const reads = [read(['c5c6', 'b7c6'], -100), read(['b6b7', 'a3b3', 'b7b3', 'a4b3', 'd3c3'], -100)];
    expect(said(fen, reads, 'b6b7').some((x) => x.kind === 'runs-through')).toBe(false);
  });
});
