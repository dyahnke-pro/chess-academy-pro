import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { scanLine } from './narrationScanner';

// 1.e4 d5 2.exd5 — White's pawn took the d5 pawn.
const before = (() => { const c = new Chess(); c.move('e4'); c.move('d5'); return c.fen(); })();
const after = (() => { const c = new Chess(before); c.move('exd5'); return c.fen(); })();
const ctx = { game: 't', ply: 3, san: 'exd5', line: '' };

describe('narrationScanner — a capture clause names the piece that WAS there', () => {
  it('passes a true capture clause on the landing square', () => {
    expect(scanLine('It won the pawn on d5.', after, 'w', ctx, before)).toEqual([]);
  });
  it('still fails a capture clause that names the wrong piece', () => {
    const v = scanLine('It won the knight on d5.', after, 'w', ctx, before);
    expect(v.map((x) => x.rule)).toEqual(['phantom-piece']);
  });
  it('still judges a NON-capture claim about the landing square on the board after', () => {
    // After exd5 a WHITE pawn stands on d5, so "their pawn on d5" is a seat error.
    const v = scanLine('Their pawn on d5 is strong.', after, 'w', ctx, before);
    expect(v.map((x) => x.rule)).toEqual(['seat-error']);
  });
  it('"Takes <piece> on <landing>" describes the move just played — judged on the board before', () => {
    // The book-move job line (Review): after exd5 the d5 pawn WAS Black's.
    expect(scanLine('Takes their pawn on d5, and they can take back.', after, 'w', ctx, before)).toEqual([]);
    expect(scanLine('Takes your pawn on d5, and you can take back.', after, 'b', ctx, before)).toEqual([]);
    expect(scanLine('Takes your pawn on d5.', after, 'w', ctx, before).map((x) => x.rule)).toEqual(['seat-error']);
    expect(scanLine('Takes the knight on d5.', after, 'w', ctx, before).map((x) => x.rule)).toEqual(['phantom-piece']);
    // bookMoveWhy's capture clause ("it wins their pawn on b5, and nothing can
    // take back") is the same claim: judged on the board before (#6, 2026-10-20).
    expect(scanLine('It wins their pawn on d5, and nothing can take back.', after, 'w', ctx, before)).toEqual([]);
    expect(scanLine('It wins your pawn on d5.', after, 'w', ctx, before).map((x) => x.rule)).toEqual(['seat-error']);
  });
  it('without fenBefore it behaves exactly as before (judged on the board after)', () => {
    const v = scanLine('It won the knight on d5.', after, 'w', ctx);
    expect(v.map((x) => x.rule)).toEqual(['phantom-piece']);
  });
});

describe('narrationScanner — a future-tense plan is judged on the board after', () => {
  it('"win their pawn on d5" after exd5 is a claim about the board after the move', () => {
    // After 1.e4 d5 2.exd5 the d5 pawn is White's: for a BLACK student it is "their" pawn.
    const v = scanLine('The plan is to win their pawn on d5.', after, 'b', ctx, before);
    expect(v).toEqual([]);
  });
});

describe('narrationScanner — a PASS sentence is read on the board before the move', () => {
  // 1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4: the bishop left b5 because …a6 hit it.
  const b4 = (() => { const c = new Chess(); for (const m of ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']) c.move(m); return c.fen(); })();
  const a4 = (() => { const c = new Chess(b4); c.move('Ba4'); return c.fen(); })();
  const pctx = { game: 't', ply: 7, san: 'Ba4', line: '' };
  it('passes the threat the move answered, said on the square it left', () => {
    expect(scanLine('If you had passed, their pawn would have taken your bishop on b5. Your move stopped it.', a4, 'w', pctx, b4)).toEqual([]);
    expect(scanLine('Pass there and their pawn takes your bishop on b5. Your move answered it.', a4, 'w', pctx, b4)).toEqual([]);
  });
  it('still fails a pass sentence that names a piece the board before did not have', () => {
    expect(scanLine('Pass there and their pawn takes your knight on b5.', a4, 'w', pctx, b4).map((x) => x.rule)).toEqual(['phantom-piece']);
  });
  it('the sentence after a pass sentence is read on the board after', () => {
    expect(scanLine('Pass there and their pawn takes your bishop on b5. Your bishop on b5 is safe.', a4, 'w', pctx, b4).map((x) => x.rule)).toEqual(['phantom-piece']);
  });
});
