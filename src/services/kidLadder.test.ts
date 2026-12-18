// The kid ladder (PLAN-KIDS-PERSONA.md): no notation, ≤ 8 words, every claim
// true on the board, the three habits in fixed words, process praise only.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { KID_HABIT_LINE, KID_PRAISE_LINE, KID_WORD_LIMIT, kidHabitFor, kidHint, kidPraise, kidShowMe } from './kidLadder';

const fenOf = (sans: string[]): string => { const c = new Chess(); for (const s of sans) c.move(s); return c.fen(); };
// Scholar's mate set up: White to play Qxf7#.
const MATE = fenOf(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']);
const MATE_MOVE = { from: 'h5', to: 'f7' };
// A free pawn: after 1.e4 d5, exd5 takes it.
const TAKE = fenOf(['e4', 'd5']);
const TAKE_MOVE = { from: 'e4', to: 'd5' };
// A quiet move: 1.e4, the knight comes out.
const QUIET = fenOf(['e4', 'e5']);
const QUIET_MOVE = { from: 'g1', to: 'f3' };
const CASES = [[MATE, MATE_MOVE], [TAKE, TAKE_MOVE], [QUIET, QUIET_MOVE]] as const;

const NOTATION = /\b[a-h][1-8]\b|\b[KQRBN]x?[a-h][1-8]|O-O|\d+\.|[+#]/;
const words = (t: string): number => t.split(/\s+/).filter(Boolean).length;

describe('the kid ladder', () => {
  it('each habit is read off the board: mate → king, capture → free, else → safe', () => {
    expect(kidHabitFor(MATE, MATE_MOVE)).toBe('king');
    expect(kidHabitFor(TAKE, TAKE_MOVE)).toBe('free');
    expect(kidHabitFor(QUIET, QUIET_MOVE)).toBe('safe');
    expect(kidHabitFor(QUIET, { from: 'a1', to: 'a5' })).toBeNull();
  });
  it('no line carries notation, and every line is 8 words or fewer', () => {
    const lines = [...Object.values(KID_HABIT_LINE), ...Object.values(KID_PRAISE_LINE)];
    for (const [fen, mv] of CASES) {
      lines.push(kidHint(fen, mv)!.text, kidShowMe(fen, mv)!.text);
    }
    for (const l of lines) {
      expect(l, l).not.toMatch(NOTATION);
      expect(words(l), l).toBeLessThanOrEqual(KID_WORD_LIMIT);
    }
  });
  it('every claim is true on the board: the lit piece is the child\'s, Show me names the real piece and capture', () => {
    for (const [fen, mv] of CASES) {
      const c = new Chess(fen);
      const h = kidHint(fen, mv)!;
      expect(h.light).toEqual([mv.from]);
      expect(c.get(mv.from as never)?.color).toBe(c.turn());
    }
    expect(kidShowMe(TAKE, TAKE_MOVE)!.text).toBe('Your pawn takes the pawn.');
    expect(kidShowMe(MATE, MATE_MOVE)!.text).toBe('Your queen goes here. Checkmate!');
    expect(kidShowMe(QUIET, QUIET_MOVE)!.text).toBe('Your knight moves here.');
    expect(kidShowMe(QUIET, QUIET_MOVE)!.light).toEqual(['g1', 'f3']);
  });
  it('praise is a process sentence, first try only, once per habit', () => {
    expect(kidPraise(TAKE, TAKE_MOVE, false, new Set())).toBeNull();
    const p = kidPraise(TAKE, TAKE_MOVE, true, new Set());
    expect(p?.text).toBe('You looked for a free capture.');
    expect(kidPraise(TAKE, TAKE_MOVE, true, new Set(['free']))).toBeNull();
    for (const l of Object.values(KID_PRAISE_LINE)) {
      expect(l).toMatch(/^You (checked|looked)/);
      expect(l).not.toMatch(/great|super|smart|amazing|awesome|incredibl|chess player/i);
    }
  });
});
