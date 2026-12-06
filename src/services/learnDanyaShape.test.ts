import { describe, it, expect } from 'vitest';
import { speaksInLearn } from './learnDanyaShape';
import { decideTurn } from '../test/learnDoorFixtures';
import { NO_PROOF } from './proof';
import { NAMES_NO_MOVE } from './studentMoveNaming';

const FEN = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

describe('Learn speaks in his shape (David 2026-12-06)', () => {
  it('their idea, danger, a mistake, a tactic and the name speak', () => {
    for (const lane of ['prophylaxis', 'theirIntent', 'threat', 'mistake', 'tactic', 'opening', 'tempo'] as const) {
      expect(speaksInLearn(lane)).toBe(true);
    }
  });

  it('the descriptions of the move just played are held', () => {
    for (const lane of ['thought', 'movePoint', 'moveIntent', 'positionFacts', 'openingTheory', 'trade'] as const) {
      expect(speaksInLearn(lane)).toBe(false);
    }
  });

  it('the door holds the line heard on 2026-12-06 and speaks their idea', () => {
    const d = decideTurn([
      { lane: 'thought', factKind: 'does', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your pawn on e4 stakes out the center and grabs space.', fen: FEN, squares: ['e4'] },
      { lane: 'theirIntent', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'What do they want? Their pawn on d5 hits your pawn on e4.', fen: FEN, squares: ['d5', 'e4'] },
    ]);
    expect(d.held).toContain('thought');
    expect(d.spoke).toContain('theirIntent');
    expect(d.spoke).not.toContain('thought');
  });

  it('a fact about a board that is gone is never said (2026-12-06: "their counterplay is d5" after d5)', () => {
    const before = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const d = decideTurn([
      { lane: 'prophylaxis', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their counterplay is the push d5, against your pawn on e4.', fen: before, squares: ['e4'] },
      { lane: 'theirIntent', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their pawn on d5 hits your pawn on e4.', fen: FEN, squares: ['d5', 'e4'] },
    ], undefined, undefined, null, null, false, null, null, 'open', null, { now: FEN, studentMove: before });
    expect(d.held).toContain('prophylaxis');
    expect(d.spoke).toContain('theirIntent');
  });

  it('the shared set speaks by its idea: their move and the structure speak, your own move is held', () => {
    const d = decideTurn([
      { lane: 'thought', factKind: 'does', seat: 'opponent', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their pawn on d5 hits your pawn on e4.', fen: FEN, squares: ['d5', 'e4'] },
    ]);
    expect(d.spoke).toContain('thought');
    const own = decideTurn([
      { lane: 'thought', factKind: 'does', seat: 'student', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your pawn on e4 stakes out the center.', fen: FEN, squares: ['e4'] },
    ]);
    expect(own.spoke).not.toContain('thought');
  });
});
