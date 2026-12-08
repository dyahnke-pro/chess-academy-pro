// whyNotMove hands-square with a rook (Danya gold, 475QvJRimkI 33…: "Black's
// last chance: …Qc2 to stop Rd1"): …Qb2 leaves d1 uncovered and Rd1 lands
// there hitting the knight on d7, which the queen on e6 also hits.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { handsSquareReason } from './whyNotMove';
import { activeLanding } from './moveStops';

const FEN = '4k3/1p1nnNrp/2p1Q1p1/P3P3/2B5/2P5/P5P1/1q3R1K b - - 2 33';
const mv = (san: string) => new Chess(FEN).move(san);
describe('hands-square: a rook let onto a file', () => {
  it('…Qb2 lets the rook on f1 into d1, where it hits the knight on d7', () => {
    expect(handsSquareReason(FEN, mv('Qb2'))).toMatchObject({ kind: 'hands-square', piece: 'rook', from: 'f1', square: 'd1', landing: { hit: { square: 'd7' } } });
  });
  it('…Qc2 keeps d1 covered: no hands-square to d1', () => {
    const r = handsSquareReason(FEN, mv('Qc2'));
    expect(r && r.kind === 'hands-square' && r.square === 'd1').toBeFalsy();
  });
  it('a rook stepping to a quiet file hits nothing: no landing (Rh1 at the start)', () => {
    expect(activeLanding('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1', 'b1')).toBeNull();
  });
});
