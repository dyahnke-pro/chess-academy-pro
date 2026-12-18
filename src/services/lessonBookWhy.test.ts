// A LESSON BOOK MOVE ON THE WHY UNIT (fix P, the lessons): where the refuted
// alternative already holds the other move and its punishing line, the beat
// says the unit built from them; with no proven cause, the old wording stays
// and the unit's reason is recorded.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { lessonBookWhy } from './whyUnit';

const fenAfter = (sans: string[]): string => { const c = new Chess(); for (const s of sans) c.move(s); return c.fen(); };

describe('lessonBookWhy', () => {
  it('the taught …Nc6 against …g6, which drops the e-pawn with check and then the rook: the unit names the contrast and the cause', () => {
    const fen = fenAfter(['e4', 'e5', 'Qh5']);
    const r = lessonBookWhy({ fenBefore: fen, taughtSan: 'Nc6', altSan: 'g6', altLineUci: ['h5e5', 'd8e7', 'e5h8'], costCp: 600, rating: 1200 });
    expect(r.unit).not.toBeNull();
    expect(r.unit?.contrast.san).toBe('g6');
    expect(r.unit?.cause.kind).toBe('material');
    if (r.unit) expect(r.text).toMatch(/g6/);
    if (r.unit) expect(r.text).not.toMatch(/(^|\s)\d+\.+\s?[NBRQKa-h]/);   // no move numbers in a spoken line
  });
  it('an alternative that costs nothing provable keeps the old wording, with a reason', () => {
    const fen = fenAfter(['e4', 'e5', 'Nf3']);
    const r = lessonBookWhy({ fenBefore: fen, taughtSan: 'Nc6', altSan: 'd6', altLineUci: ['d2d4'], costCp: 30, rating: 1200 });
    expect(r.unit).toBeNull();
    if (!r.unit) expect(r.missing).toBeTruthy();
  });
  it('an illegal move is named, never guessed', () => {
    const r = lessonBookWhy({ fenBefore: new Chess().fen(), taughtSan: 'Nc6', altSan: 'e4', altLineUci: [], costCp: 100, rating: 1200 });
    expect(r.unit).toBeNull();
  });
});
