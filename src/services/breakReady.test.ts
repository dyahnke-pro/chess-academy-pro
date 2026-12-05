import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { breakNotReady } from './breakReady';
import { renderBreakNotReady } from './teachingSentence';

const fenOf = (sans: string): string => { const c = new Chess(); for (const s of sans.split(' ')) c.move(s); return c.fen(); };

describe('breakReady', () => {
  it('their …c6 prepares …d5, but the student hits d5 three times to their two', () => {
    const fen = 'rnbqkb1r/pppppppp/5n2/8/2P1P3/2N5/PP1P1PPP/R1BQKBNR b KQkq - 0 3';
    const b = breakNotReady(fen, 'c6', 'w');
    expect(b).toMatchObject({ square: 'd5', push: 'd5', against: 3, support: 2 });
    expect(renderBreakNotReady(b!)).toBe('Their c6 prepares d5, but you hit d5 three times to their two — the push isn\'t ready yet.');
  });
  it('says the break is not ready only when the student hits the square more', () => {
    // Same board, the student Black: two against two is ready enough — silent.
    expect(breakNotReady(fenOf('e4 e5 Nf3 Nc6 Bc4 Nf6'), 'c3', 'b')).toBeNull();
  });
  it('never reads the student\'s own move', () => {
    expect(breakNotReady(fenOf('e4 e5 Nf3 Nc6 Bc4 Nf6'), 'c3', 'w')).toBeNull();
  });
});
