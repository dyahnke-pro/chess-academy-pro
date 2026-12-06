import { describe, it, expect } from 'vitest';
import { factSpeaksInLearn } from './learnDanyaShape';

describe('the ledger is a standing read, held in Learn (game 1 walk, 2026-12-06)', () => {
  it('holds pictureLedger, keeps the target', () => {
    expect(factSpeaksInLearn({ lane: 'thought', group: 'structure', seat: 'student', computer: 'pictureLedger' })).toBe(false);
    expect(factSpeaksInLearn({ lane: 'thought', group: 'structure', seat: 'student', computer: 'pictureTarget' })).toBe(true);
  });
});
