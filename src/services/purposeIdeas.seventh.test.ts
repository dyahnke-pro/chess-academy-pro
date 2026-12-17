// The rook headed for the seventh rank (358seoKegqA, 43.Rd4): with the queens
// off, Rd4 puts d7 one step up the d-file; the engine's read with White to
// move again plays Rd7+ (bench r4, depth 12), a check that hits b7.
import { describe, it, expect } from 'vitest';
import { purposeIdeas } from './purposeIdeas';
import { renderPurposeIdea } from './teachingSentence';

const line = (moves: string, evaluation: number) => ({ rank: 1, evaluation, mate: null, moves: moves.split(' ') });
const FEN = '8/1p3kp1/7p/p1P5/4R1P1/1P4K1/r6P/8 w - - 0 43';
const AFTER = [line('f7e8 g3f4 a2h2 b3b4 a5a4', -42)];
const PASS = [line('d4d7 f7f6 d7b7 a2c2 b7b5', 35)];

describe('seventh', () => {
  it('Rd4 aims for d7: left alone, Rd7+ checks and hits the loose pawn on b7', () => {
    const r = purposeIdeas({ fenBefore: FEN, san: 'Rd4', lines: [], before: [], after: AFTER, passAfter: PASS }).find((x) => x.kind === 'seventh');
    expect(r).toMatchObject({ kind: 'seventh', step: 'Rd7+', to: 'd7', check: true, hits: [{ square: 'b7', piece: 'p' }] });
    expect(renderPurposeIdea(r!, 'Rd4', true, 'k')).toMatch(/Rd4 (aims for d7 on the seventh rank: left alone|heads for the seventh rank: if they let it), Rd7\+ comes with check and hits their pawn on b7\./);
  });
  it('silent when the engine with the mover to move again does not play the step', () => {
    expect(purposeIdeas({ fenBefore: FEN, san: 'Rd4', lines: [], before: [], after: AFTER, passAfter: [line('g3f4 a2c2 d4d7', 2)] }).some((x) => x.kind === 'seventh')).toBe(false);
  });
  it('silent when the step gains too little on the reads', () => {
    expect(purposeIdeas({ fenBefore: FEN, san: 'Rd4', lines: [], before: [], after: [line('f7e8 g3f4', 20)], passAfter: PASS }).some((x) => x.kind === 'seventh')).toBe(false);
  });
  it('silent with the queens on (the same rook move, a queen each added)', () => {
    const q = '3q4/1p3kp1/7p/p1P5/4R1P1/1P4K1/r6P/3Q4 w - - 0 43';
    expect(purposeIdeas({ fenBefore: q, san: 'Rd4', lines: [], before: [], after: AFTER, passAfter: PASS }).some((x) => x.kind === 'seventh')).toBe(false);
  });
});
