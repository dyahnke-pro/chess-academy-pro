// danya v5b (358seoKegqA #229): Ra4 goes to the half-open a-file to hit the pawn on a3 — the step names the pawn.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { stepDoes } from './planIdeas';

const step = (fen: string, san: string) => { const c = new Chess(fen); const m = c.move(san); return stepDoes(fen, m, c.fen(), m.color).find((d) => d.k === 'file'); };
const FEN = '3k4/1p4p1/3K3p/1PP5/3R2P1/p5r1/8/8 w - - 2 53';

describe('the rook file step names the pawn it newly hits', () => {
  it('the row board: Ra4 is on the half-open a-file, hitting their pawn on a3', () => {
    expect(step(FEN, 'Ra4')).toEqual({ k: 'file', file: 'a', open: false, target: 'a3' });
  });
  it('control: Rf4 takes the open f-file and hits no pawn', () => {
    expect(step(FEN, 'Rf4')).toEqual({ k: 'file', file: 'f', open: true, target: null });
  });
  it('control: a pawn the rook already hit before the move is not new', () => {
    // the rook slides down the a-file from a8 to a6: it hit a3 from a8? no — a7 pawn blocks; from a5 it does.
    const fen = '3k4/6p1/3K3p/R7/6P1/p5r1/8/8 w - - 0 1';
    expect(step(fen, 'Ra4')?.target ?? null).toBe(null);
  });
});
