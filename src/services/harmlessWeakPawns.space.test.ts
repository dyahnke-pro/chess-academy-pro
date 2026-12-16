// Mirror build 6, -FRuDd_oXz4 #254: more space with no pawn play on the
// crippled wing is no edge — said only with the engine's level read.
import { describe, it, expect } from 'vitest';
import { crippledWing, spaceWithoutPlay } from './harmlessWeakPawns';

// His line …Nh8 f3, the board before …f5 (the engine: …f5, -18 at depth 20).
const FEN = 'r1b2rkn/p1p1qppp/1p1p4/2nPp2P/2P1P3/3BBPP1/P1P4K/R2Q1RN1 b - - 0 17';
// One move on, after …f5: Black has taken space back, the lead is under the one rule's margin.
const AFTER_F5 = 'r1b2rkn/p1p1q1pp/1p1p4/2nPpp1P/2P1P3/3BBPP1/P1P4K/R2Q1RN1 w - - 0 18';
describe('spaceWithoutPlay', () => {
  it('the row board: White has more space, a crippled queenside, and the engine is level', () => {
    const best = { cp: -18, mate: null };
    const w = crippledWing(FEN, 'w', best);
    expect(w?.side).toBe('w');
    expect(w?.wing).toBe('queenside');
    expect(spaceWithoutPlay(FEN, w!, 'w', best)).toBe('You have more space, but it is no edge by itself: with no passed pawn to be made on the queenside, the engine has the game level. Space counts only where there is a plan to use it.');
  });
  it('control: after …f5 the space lead is gone by the one rule — not said', () => {
    const best = { cp: -20, mate: null };
    const w = crippledWing(AFTER_F5, 'w', best);
    expect(w).not.toBeNull();
    expect(spaceWithoutPlay(AFTER_F5, w!, 'w', best)).toBeNull();
  });
  it('control: no engine read, no sentence', () => {
    const w = crippledWing(FEN, 'w', { cp: -20, mate: null })!;
    expect(spaceWithoutPlay(FEN, w, 'w', null)).toBeNull();
  });
  it('control: the engine has one side clearly better — not said', () => {
    const w = crippledWing(FEN, 'w', { cp: -20, mate: null })!;
    expect(spaceWithoutPlay(FEN, w, 'w', { cp: 140, mate: null })).toBeNull();
    expect(spaceWithoutPlay(FEN, w, 'w', { cp: -140, mate: null })).toBeNull();
  });
  it('control: a piece up for one side (level only by the attack) — not said', () => {
    // The game board at move 20: White is a knight up and the engine reads 0.00.
    const fen = 'r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B1P2/P1P3K1/R2Q1RN1 b - - 0 20';
    const best = { cp: 0, mate: null };
    const w = crippledWing(fen, 'w', best);
    expect(w).not.toBeNull();
    expect(spaceWithoutPlay(fen, w!, 'w', best)).toBeNull();
  });
  it('control: the crippled side does not own more space — not said', () => {
    // The same queenside, White's centre pawns back on d3/e3: no space lead.
    const fen = 'r1b2rkn/p1p1q1pp/1p1p4/2n1pp2/2P5/3PPPP1/P1P4K/R2Q1RN1 w - - 0 18';
    const best = { cp: 0, mate: null };
    const w = crippledWing(fen, 'w', best);
    expect(w).not.toBeNull();
    expect(spaceWithoutPlay(fen, w!, 'w', best)).toBeNull();
  });
});

// The wire: the space verdict is its OWN fact after the crippled-wing fact
// (one idea a fact; coordinator, builder 12), so the decider can say the wing
// without it.
import { readBoardAll } from './boardComputers';
describe('harmlessWeakPawns registry row — the wing and the space verdict are two facts', () => {
  const texts = (fen: string, cp: number): string[] =>
    readBoardAll('harmlessWeakPawns', { fen, student: 'w', best: { cp, mate: null } }).map((f) => f.text);
  // -FRuDd_oXz4 ply 20, after …b6.
  const PLY20 = 'r1bq1rk1/p1p2ppp/1p1p1nn1/3Pp3/2P1P3/3B1N1P/P1P2PP1/R1BQ1RK1 w - - 0 11';
  it('ply 20: two facts, the first exactly the two wing sentences', () => {
    const t = texts(PLY20, 0);
    expect(t).toHaveLength(2);
    expect(t[0]).toBe('Your three pawns on the queenside, a2, c2 and c4, stand on only two files because of the doubled c-pawns. Against their three there, pushing them cannot make a passed pawn, so that wing gives you no pawn play.');
    expect(t[1]).toBe('You have more space, but it is no edge by itself: with no passed pawn to be made on the queenside, the engine has the game level. Space counts only where there is a plan to use it.');
  });
  it('the row board: the space verdict is its own fact', () => {
    const t = texts(FEN, -18);
    expect(t.filter((x) => /more space/.test(x))).toEqual(['You have more space, but it is no edge by itself: with no passed pawn to be made on the queenside, the engine has the game level. Space counts only where there is a plan to use it.']);
    expect(t.some((x) => /queenside/.test(x) && !/more space/.test(x))).toBe(true);
  });
  it('control: no space edge (after …f5) — the wing fact alone, no second fact', () => {
    const t = texts(AFTER_F5, -20);
    expect(t.some((x) => /queenside/.test(x))).toBe(true);
    expect(t.some((x) => /more space/.test(x))).toBe(false);
  });
  it('control: one side clearly better — the wing sentence stands alone', () => {
    const all = texts(FEN, 140);
    expect(all.some((x) => /queenside/.test(x))).toBe(true);
    expect(all.some((x) => /more space/.test(x))).toBe(false);
  });
});
