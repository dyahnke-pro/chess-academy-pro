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

// The wire: the registry's fact carries the lesson after the wing sentence.
import { readBoardAll } from './boardComputers';
describe('harmlessWeakPawns registry row — the lesson rides on the crippled-wing fact', () => {
  const texts = (fen: string, cp: number): string[] =>
    readBoardAll('harmlessWeakPawns', { fen, student: 'w', best: { cp, mate: null } }).map((f) => f.text);
  it('says it on the row board, after the wing sentence', () => {
    const t = texts(FEN, -18).find((x) => /more space/.test(x));
    expect(t).toMatch(/\. You have more space, but it is no edge by itself: with no passed pawn to be made on the queenside, the engine has the game level\. Space counts only where there is a plan to use it\.$/);
  });
  it('control: one side clearly better — the wing sentence stands alone', () => {
    const all = texts(FEN, 140);
    expect(all.some((x) => /queenside/.test(x))).toBe(true);
    expect(all.some((x) => /more space/.test(x))).toBe(false);
  });
});
