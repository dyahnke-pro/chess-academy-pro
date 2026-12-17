// A queen line its own minor piece shuts (358seoKegqA #15, #26).
import { describe, it, expect } from 'vitest';
import { queenLineShut } from './boardJudgements';
import { renderQueenLineShut } from './teachingSentence';

describe('queenLineShut', () => {
  it('…Bd7 blocks the check and shuts the d-file: the queen no longer hits the loose pawn on d5', () => {
    const r = queenLineShut('rnbqkb1r/ppp1pppp/5n2/1B1P4/8/8/PPPP1PPP/RNBQK1NR b KQkq - 2 3', 'Bd7');
    expect(r).toEqual([{ side: 'b', queen: 'd8', blocker: 'd7', blockerPiece: 'b', target: 'd5', targetPiece: 'p', ownTarget: false, line: 'file' }]);
    expect(renderQueenLineShut({ ...r[0], mine: false })).toBe('Their bishop on d7 stands in front of their queen on d8 and shuts the d-file, so the queen does not hit your pawn on d5, which nothing guards.');
  });
  it('after d4 the bishop on d7 keeps the queen from guarding their knight on d5', () => {
    const r = queenLineShut('rn1qkb1r/pppbpppp/8/3n4/8/8/PPPPBPPP/RNBQK1NR w KQkq - 0 5', 'd4');
    expect(r).toEqual([{ side: 'b', queen: 'd8', blocker: 'd7', blockerPiece: 'b', target: 'd5', targetPiece: 'n', ownTarget: true, line: 'file' }]);
    expect(renderQueenLineShut({ ...r[0], mine: false })).toBe('Their bishop on d7 stands in front of their queen on d8 and shuts the d-file, so the queen does not guard their knight on d5, and nothing else does.');
  });
  it('not once c4 guards the pawn on d5 (control)', () => {
    expect(queenLineShut('rn1qkb1r/pppbpppp/5n2/3P4/8/8/PPPP1PPP/RNBQK1NR w KQkq - 3 4', 'c4')).toEqual([]);
  });
  it('not when the bishop has left d7 (control)', () => {
    expect(queenLineShut('rn1qkb1r/pppbpppp/8/3n4/3P4/8/PPP1BPPP/RNBQK1NR b KQkq - 0 5', 'Bf5')).toEqual([]);
  });
});
