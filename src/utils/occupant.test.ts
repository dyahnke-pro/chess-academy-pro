import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { occupant } from './occupant';

describe('occupant', () => {
  it('returns the piece on an occupied square', () => {
    expect(occupant(new Chess(), 'e1')).toEqual({ type: 'k', color: 'w' });
  });
  it('throws, naming the square, when the square is empty', () => {
    expect(() => occupant(new Chess(), 'e4')).toThrow('no piece on e4');
  });
});
