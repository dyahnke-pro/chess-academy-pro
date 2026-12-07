// PROPHYLAXIS BY A PIECE (moveFundamentals): the move covers a square a minor
// of theirs could develop to safely, and now loses material there.
import { describe, it, expect } from 'vitest';
import { computeMoveFundamentals } from './moveFundamentals';

const led = (fen: string, san: string, side: 'white' | 'black'): string[] => computeMoveFundamentals(fen, san, side).filter((f) => f.id === 'prophylaxis').map((f) => f.led);

describe('piece prophylaxis', () => {
  it('Qc2 takes f5 from their bishop (lLkqjBOGgek#143)', () => {
    expect(led('rnbqk1nr/pp3ppp/2pb4/3p2B1/3P4/2N2N2/PP2PPPP/R2QKB1R w KQkq - 2 7', 'Qc2', 'white')).toContain('takes the f5 square away from their bishop');
  });
  it('a quiet developing move that covers nothing new says nothing', () => {
    expect(led('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 'Nc6', 'black')).toEqual([]);
  });
  it('…Bf5 now, before Bd3 covers it (lLkqjBOGgek#19)', () => {
    const f = computeMoveFundamentals('rnb1k1nr/pp3ppp/2pq4/3p4/3P4/2N1PN2/PP3PPP/R2QKB1R b KQkq - 0 8', 'Bf5', 'black').filter((x) => x.id === 'square-race');
    expect(f.map((x) => x.led)).toContain('takes f5 while it is free — after Bd3, their bishop would cover it');
  });
});
