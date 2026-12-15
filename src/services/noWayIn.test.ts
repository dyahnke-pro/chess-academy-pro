// Their queen and rook can check a bare king, but every check loses the checker: who covers what.
import { describe, it, expect } from 'vitest';
import { noWayIn } from './noSafeChecks';

describe('noWayIn', () => {
  it('after …Rxh5: the knight holds g5, the queen holds g4', () => {
    const r = noWayIn('r5k1/p1p3pp/3p4/2pP3r/2P2p1q/5Q1N/P1P2PK1/R4R2 w - - 0 24', 'w', { cp: 300, mate: null });
    expect(r?.text).toBe('Their attack has no way in: every square they could check from is covered. Your knight on h3 covers g5 and guards your pawn on f2. Your queen on f3 covers g4 and guards your knight on h3. Your pawn on f2 covers g3. So each check just loses the checking piece.');
  });
  it('after Rh1 the rook is the knight\'s guard', () => {
    const r = noWayIn('r5k1/p1p3pp/3p4/2pP3r/2P2p1q/5Q1N/P1P2PK1/R6R b - - 1 24', 'w', { cp: 300, mate: null });
    expect(r?.text).toContain('Your rook on h1 guards your knight on h3.');
    expect(r?.text).toContain('Your knight on h3 covers g5');
  });
  it('not said when one of the checks is safe (the knight is off h3, so g5 is open)', () => {
    expect(noWayIn('r5k1/p1p3pp/3p4/2pP3r/2P2p1q/5Q2/P1P2PK1/R4RN1 w - - 0 24', 'w', { cp: 300, mate: null })).toBeNull();
  });
  it('not said on a quiet board', () => {
    expect(noWayIn('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'w', { cp: 300, mate: null })).toBeNull();
  });
  it('is not said for an attack the engine says is winning, nor with no engine read (31.Rg6+: "Your attack has no way in" a move before mate)', () => {
    const fen = 'r5k1/p1p3pp/3p4/2pP3r/2P2p1q/5Q1N/P1P2PK1/R4R2 w - - 0 24';
    expect(noWayIn(fen, 'w', { cp: -300, mate: null })).toBeNull();
    expect(noWayIn(fen, 'w', { cp: null, mate: -3 })).toBeNull();
    expect(noWayIn(fen, 'w', null)).toBeNull();
  });
});
