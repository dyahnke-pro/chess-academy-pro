import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { intentsFromReads } from './reviewMoveIntent';
import type { CachedEval } from './positionEvalCache';

// Hand walk 2026-12-17, R10: "You played e4 first, to free your light-squared
// bishop for bishop to d3." — Bd3 never came. Walking a finished game, a
// prepared move is the move's purpose only when the game went on to play it.
const game = (sans: string[]): { ply: number; san: string; fenAfter: string }[] => {
  const c = new Chess();
  return sans.map((san, i) => { const m = c.move(san); return { ply: i + 1, san: m.san, fenAfter: c.fen() }; });
};
const reads = new Map<number, CachedEval>([
  [4, { evaluation: 30, depth: 18, bestMove: 'f1c4', pv: ['f1c4', 'g8f6', 'e1g1'] }],
  [5, { evaluation: 30, depth: 18, bestMove: 'g8f6', pv: ['g8f6', 'e1g1', 'f8c5'] }],
]);

describe('a prepared move the game never played is not the move\'s purpose', () => {
  it('Bc4 "clears the way to castle" when the game castled next', () => {
    const moves = game(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'O-O', 'Be7', 'd3', 'd6', 'Nc3', 'h6']);
    expect(intentsFromReads(moves, 'white', reads).get(5)?.text ?? '').toMatch(/castle/);
  });
  it('the game went on without castling: no castling plan is claimed', () => {
    const moves = game(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Be7', 'Nc3', 'd6', 'h3', 'h6']);
    expect(intentsFromReads(moves, 'white', reads).get(5)?.text ?? '').not.toMatch(/castle/);
  });
});
