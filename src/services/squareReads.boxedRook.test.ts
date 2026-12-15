// The stranded queen and the rook stuck beside it, boxed in by its own men.
import { describe, it, expect } from 'vitest';
import { queenAdrift } from './squareReads';
import { renderQueenAdrift } from './teachingSentence';

const say = (fen: string): string | null => {
  const q = queenAdrift(fen, 'b');
  return q ? renderQueenAdrift({ mine: false, queen: q.queen, safe: q.safe, boxedRook: q.boxedRook }) : null;
};

describe('the rook boxed in beside the stranded queen', () => {
  it('after Re6: their queen has no safe square and their rook on h5 cannot move', () => {
    expect(say('5rk1/p1p5/3pR2p/2pP2pr/2P2p1q/5Q1N/P1P2P2/5K1R b - - 1 27'))
      .toBe("Their queen on h4 is stranded in no man's land: it hits nothing loose there, and it has no safe square to go to. Their rook on h5 is stuck beside it: its own pawn on g5, queen on h4 and pawn on h6 stand on every square next to it, so it cannot move at all.");
  });
  it('a rook that can still move is not called stuck (their g-pawn is still on g7)', () => {
    const t = say('5rk1/p1p3p1/3pR2p/2pP3r/2P2p1q/5Q1N/P1P2P2/5K1R b - - 1 27') ?? '';
    expect(t).not.toMatch(/stuck beside it/);
  });
});
