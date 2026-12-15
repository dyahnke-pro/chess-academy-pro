import { describe, it, expect } from 'vitest';
import { frozenTarget } from './frozenTarget';

// After Rxg4 in a rook ending a piece up: the doubled c4 pawn is frozen and
// out-counted. The engine's best line (depth 12) lets it go, …Re4 Kg2 …Rxc4,
// and still scores the board +2.5 for White.
const BOARD = '4rk2/p1p2r2/3p3p/2pP4/2P2pR1/7N/P1P2P2/5K1R b - - 0 33';
const BEST = ['e8e4', 'f1g2', 'e4c4', 'h1e1', 'f7f5', 'g4h4', 'h6h5'];

describe('frozenTarget: a pawn the student can afford to lose', () => {
  it('says the pawn falls in the best line and the standing after it', () => {
    const r = frozenTarget(BOARD, 'w', { bestUci: BEST, studentCp: 253 });
    expect(r).not.toBeNull();
    expect(r!.pawn).toBe('c4');
    expect(r!.affordable).toBe('…Rxc4');
    expect(r!.text).toContain("You can afford to let it go: the engine's best line gives it up to …Rxc4, and you are still clearly better after it.");
    expect(r!.text).not.toContain('before it drops');
  });

  it('no engine read: the old close, no verdict', () => {
    const r = frozenTarget(BOARD, 'w');
    expect(r!.affordable).toBeNull();
    expect(r!.text).toContain('Bring a guard to it, or find play elsewhere before it drops.');
  });

  it('control: the same line with the board only level keeps the warning', () => {
    const r = frozenTarget(BOARD, 'w', { bestUci: BEST, studentCp: 20 });
    expect(r!.affordable).toBeNull();
    expect(r!.text).toContain('before it drops');
  });

  it('control: a best line that never takes the pawn keeps the warning', () => {
    const r = frozenTarget(BOARD, 'w', { bestUci: ['f4f3', 'h3f4', 'e8b8', 'f1g1'], studentCp: 371 });
    expect(r!.affordable).toBeNull();
    expect(r!.text).toContain('before it drops');
  });

  it('control: said to the side winning the pawn, nothing about affording it', () => {
    const r = frozenTarget(BOARD, 'b', { bestUci: BEST, studentCp: -253 });
    expect(r!.text).toContain('Bring them all to bear on it.');
    expect(r!.text).not.toContain('afford');
  });
});

describe('frozenTarget: no count while the side to move is in check', () => {
  // After Qc8+ the old read said "Your pawn on f2 will fall … none of yours can
  // guard it" with the king on f1 right beside it: White could not be handed
  // the move while Black stood in check, so every White guard read as absent.
  const CHECK = '2Q2k2/p1p2r2/3p2Rp/2pPr3/2P2ppq/7N/P1P2P2/5K1R b - - 5 31';
  it('says nothing on the board with the check on', () => {
    expect(frozenTarget(CHECK, 'w')).toBeNull();
  });
  it('control: the same board without the check counts the king as the guard of f2', () => {
    const QUIET = '5k2/p1p2r2/2Qp2Rp/2pPr3/2P2ppq/7N/P1P2P2/5K1R b - - 5 31';
    const r = frozenTarget(QUIET, 'w');
    expect(r === null || r.pawn !== 'f2').toBe(true);
  });
});
