import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { chainLever } from './chainLever';

const fenAfter = (sans: string): string => { const c = new Chess(); for (const s of sans.split(' ')) c.move(s); return c.fen(); };
const G = 'e4 e6 d4 d5 e5 c5 Nf3 Nc6 Bd3 c4 Be2 b5';

describe('chainLever — their chain, its base, your pawns that reach it (6si_sctYAS0)', () => {
  it('after 6…b5: the chain b5–c4, base b5, the a- and b-pawns — when the engine wants a lever', () => {
    const r = chainLever(fenAfter(G), 'w', ['b2b3', 'e1g1']);
    expect(r?.base).toBe('b5');
    expect(r?.chain).toEqual(['b5', 'c4']);
    expect(r?.levers).toEqual(['a2', 'b2']);
    expect(r?.text).toMatch(/b5/);
    expect(r?.text).not.toMatch(/\bb3\b|\ba4\b/);
  });
  it('silent when the engine wants no lever (never points at a losing push)', () => {
    expect(chainLever(fenAfter(G), 'w', ['e1g1', 'b1c3'])).toBeNull();
  });
  it('after 8…Ba6: still the base b5, now takeable', () => {
    const r = chainLever(fenAfter(`${G} b3 Qb6 a4 Ba6`), 'w', ['a4b5']);
    expect(r?.base).toBe('b5');
  });
});
