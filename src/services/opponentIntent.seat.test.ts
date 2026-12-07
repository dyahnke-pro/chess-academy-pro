import { describe, it, expect } from 'vitest';
import { readBoard } from './boardComputers';

const lines = [{ rank: 1, evaluation: 30, moves: ['g1f3', 'b8c6'], depth: 12, mate: null }] as never;

describe('opponentIntent seat', () => {
  it('names their idea on their move', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(readBoard('opponentIntent', { fen, topLines: lines, student: 'b' })?.text).toMatch(/Nf3/);
  });
  it('says nothing when the student is to move (the move is theirs, not the opponent’s)', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(readBoard('opponentIntent', { fen, topLines: lines, student: 'w' })).toBeNull();
  });
});
