import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { breakAfter, breakNotReadyLine } from './breakReady';

const fenOf = (sans: string): string => { const c = new Chess(); for (const s of sans.split(' ')) c.move(s); return c.fen(); };

describe('breakReady', () => {
  it('counts the square a move prepares to push to', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.c3: c3 prepares d4.
    const r = breakAfter(fenOf('e4 e5 Nf3 Nc6 Bc4 Nf6'), 'c3');
    const d4 = r.find((x) => x.square === 'd4');
    expect(d4).toBeDefined();
    expect(d4!.support).toBe(2); // c3, Nf3
    expect(d4!.against).toBe(2); // e5, Nc6
  });
  it('says the break is not ready only when the student hits the square more', () => {
    // Same board, the student Black: two against two is ready enough — silent.
    expect(breakNotReadyLine(fenOf('e4 e5 Nf3 Nc6 Bc4 Nf6'), 'c3', 'b')).toBeNull();
  });
  it('never reads the student\'s own move', () => {
    expect(breakNotReadyLine(fenOf('e4 e5 Nf3 Nc6 Bc4 Nf6'), 'c3', 'w')).toBeNull();
  });
});
