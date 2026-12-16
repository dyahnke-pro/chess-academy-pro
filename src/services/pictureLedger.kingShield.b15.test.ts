// Mirror build 15, 6si_sctYAS0 #125: when the target turns to e6 it is said
// why — it is the one pawn between the student's pieces and their king.
import { describe, it, expect } from 'vitest';
import { kingShieldPawn } from './pictureLedger';
import { renderTarget } from './teachingSentence';

// The game board after …f6 (White to play exf6).
const FEN = 'r3kbnr/p5pp/1qn1pp2/4P3/2pP4/5N2/2P2PPP/RNBQ1RK1 w kq - 0 13';

describe('target — the pawn that shields a king', () => {
  it('e6 is the only pawn in front of their king on e8', () => {
    expect(kingShieldPawn(FEN, 'e6')).toEqual({ king: 'e8' });
    const text = renderTarget({ mine: true, now: false, thing: 'the pawn on e6', shield: kingShieldPawn(FEN, 'e6'), attackers: 5, defenders: 3, levers: true, stem: 1 });
    expect(text).toContain('It is the only pawn in front of their king on e8, so it stands between your pieces and the king.');
  });
  it('control: the pawn on c4 has no king behind it', () => {
    expect(kingShieldPawn(FEN, 'c4')).toBeNull();
  });
  it('control: a bishop on e7 stands between the pawn and the king', () => {
    expect(kingShieldPawn('r3k1nr/p3b1pp/1qn1pp2/4P3/2pP4/5N2/2P2PPP/RNBQ1RK1 w kq - 0 13', 'e6')).toBeNull();
  });
  it('control: a second pawn of theirs on the file — this one is not the whole shield', () => {
    expect(kingShieldPawn('r3kbnr/p3p1pp/1qn1pp2/8/2pP4/5N2/2P2PPP/RNBQ1RK1 w kq - 0 13', 'e6')).toBeNull();
  });
});
