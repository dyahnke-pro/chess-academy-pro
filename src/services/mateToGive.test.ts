// Voice check 2026-12-17: Learn and chat said "[king-read] There is a mate on
// the board — look for it before you take their rook on c3" and then
// "[concept] You have mate in one with your queen — a forced checkmate is
// coming unless it is answered right now". The student's own mate was worded
// as a threat to answer, and the one mate was two claims, so both were said.
import { describe, it, expect } from 'vitest';
import { renderTacticConcept } from './conceptEngine';
import { mateOnBoardKey, mateConceptKey } from './conceptKey';
import { mateOrMaterial } from './kingAttackReads';
import { detectTactics } from './tacticsDetector';

// White to move: Re8 is mate, and their rook on c3 hangs to the queen.
const FEN = '6k1/5ppp/8/8/8/2r5/3Q1PPP/4R1K1 w - - 0 1';

describe('the mate the student can give', () => {
  it('is said as the student\'s chance, never as a threat to answer', () => {
    const mate = detectTactics(FEN).tactics.find((t) => t.type === 'mate_threat' && t.beneficiary === 'w');
    expect(mate, 'the detector sees White\'s mate in one').toBeTruthy();
    const c = renderTacticConcept(mate!, FEN);
    expect(c?.full).not.toMatch(/unless it is answered/);
    expect(c?.full).toMatch(/ends the game/);
  });

  it('their mate against the side to move still reads as a threat to answer', () => {
    // Same board, Black to move: White's mate in one is a threat Black must answer.
    const fen = FEN.replace(' w ', ' b ');
    const mate = detectTactics(fen).tactics.find((t) => t.type === 'mate_threat' && t.beneficiary === 'w');
    if (!mate) return;
    expect(renderTacticConcept(mate, fen)?.full).toMatch(/unless it is answered/);
  });

  it('the king read and the concept are ONE claim, so one is said', () => {
    const kr = mateOrMaterial(FEN, 'w', [{ moves: ['e1e8'], evaluation: 0, mate: 1 }]);
    expect(kr?.id).toBe('mate-over-material');
    const mate = detectTactics(FEN).tactics.find((t) => t.type === 'mate_threat' && t.beneficiary === 'w')!;
    expect(kr?.claim).toBe(mateOnBoardKey('w', FEN));
    expect(mateConceptKey('mate_threat', mate.involvedSquares, FEN)).toBe(kr?.claim);
  });
});
