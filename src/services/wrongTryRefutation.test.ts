import { describe, it, expect } from 'vitest';
import { readWrongTry, type RefutationEngine } from './wrongTryRefutation';
import type { StockfishAnalysis } from '../types';

function engineSays(bestMove: string, evaluation: number, isMate = false): RefutationEngine {
  return {
    analyzePosition: () => Promise.resolve({
      bestMove, evaluation, isMate, mateIn: null, depth: 12, topLines: [], nodesPerSecond: 0,
    } as StockfishAnalysis),
  };
}

// Real puzzle from the hand walk 2026-10-01: Black to move; R2b3 drops d6.
const FEN = '1r4k1/p2b1p1p/3ppbp1/q7/4P3/P1PQ1NPP/1r3PB1/R1R3K1 b - - 2 23';

describe('readWrongTry — what a wrong try runs into', () => {
  it('names the refutation, from the board, in the weighing register', async () => {
    const r = await readWrongTry(FEN, 'R2b3', engineSays('d3d6', 66));
    expect(r).toEqual(expect.objectContaining({ kind: 'refuted', text: 'R2b3? It lets them play Qxd6, winning a pawn — and the chance is gone.', replyFrom: 'd3', replyTo: 'd6' }));
  });

  it('a try that still wins is never called wrong', async () => {
    // Black to move, so White-POV -400 means Black is +4 after the try.
    const r = await readWrongTry(FEN, 'R2b3', engineSays('d3d6', -400));
    expect(r?.kind).toBe('also-good');
    expect(r?.text).toMatch(/still keeps you on top/);
  });

  it('a quiet refutation says what their reply does (David 2026-10-10: tactics say why the try failed)', async () => {
    const r = await readWrongTry(FEN, 'R2b3', engineSays('e4e5', 66));
    expect(r?.text).toBe('R2b3? It lets them play e5, which attacks the bishop on f6 — and the chance is gone.');
  });

  it('a quiet reply that wins nothing concrete says the chance is gone (one teacher, 2026-10-11)', async () => {
    const r = await readWrongTry(FEN, 'R2b3', engineSays('g1h2', 66));
    expect(r?.text).toBe('R2b3? Then Kh2 — and the chance is gone.');
  });

  it('a forced mate against the try is said as mate', async () => {
    const r = await readWrongTry(FEN, 'R2b3', engineSays('g1h2', 100000, true));
    expect(r?.text).toBe('R2b3? Then Kh2, and they have a forced mate.');
  });

  it('an illegal try reads nothing', async () => {
    expect(await readWrongTry(FEN, 'Qh1', engineSays('d3d6', 66))).toBeNull();
  });
});

describe('composeWrongTryLine — one line per miss', () => {
  it('orders why → method → where, as one line', async () => {
    const { composeWrongTryLine } = await import('./wrongTryRefutation');
    expect(composeWrongTryLine('Re1? Then axb5, winning your bishop on b5.', 'This was the moment to slow down', 'Look at what your queen can do.'))
      .toBe('Re1? Then axb5, winning your bishop on b5. This was the moment to slow down. Look at what your queen can do.');
  });
  it('drops empty parts and says a repeated part once', async () => {
    const { composeWrongTryLine } = await import('./wrongTryRefutation');
    expect(composeWrongTryLine(null, null, 'Look for the most forcing move.')).toBe('Look for the most forcing move.');
    expect(composeWrongTryLine('Look for a fork.', 'Look for a fork.', null)).toBe('Look for a fork.');
  });
});

describe('a review try (holdsAtCp)', () => {
  it('a try that keeps the position as well as the best move holds', async () => {
    const { readWrongTry } = await import('./wrongTryRefutation');
    const start = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const engine = { analyzePosition: async () => ({ bestMove: 'g8f6', evaluation: -26, isMate: false, mateIn: null, depth: 12, topLines: [{ rank: 1, evaluation: -26, moves: ['g8f6'], mate: null }], nodesPerSecond: 0 }) };
    const r = await readWrongTry(start, 'a3', engine as never, 39);
    expect(r?.kind).toBe('holds');
  });
});
