// ONE TABLE, EVERY DOOR (David 2026-12-04: "Make these changes at the root of
// coach's narration pathway so any change hits all surfaces at once"). What is
// not his voice is decided in ONE place, `hisVoice.ts`; every door that decides
// what the coach says reads it. A door that stops reading it — or a new door
// that never did — fails here.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { inHisVoice } from '../services/hisVoice';

const DOORS = [
  // Lessons, Review's thought, How to think (the one composer).
  'src/services/thoughtComposer.ts',
  // Review's own lines, read this position, the phase changes (the one door).
  'src/services/coachDecider.ts',
  // Learn's turn.
  'src/services/learnTurnDoor.ts',
];

describe('his voice is decided in one table and read by every door', () => {
  for (const door of DOORS) {
    it(`${door} reads the table`, () => {
      const src = readFileSync(door, 'utf8').replace(/\/\/[^\n]*/g, '');
      expect(src).toMatch(/from '\.\/hisVoice'/);
      expect(src).toMatch(/\b(inHisVoice|hisVoiceOf)\(/);
    });
  }
  it('the opening name and what is attacked now always speak', () => {
    expect(inHisVoice({ computer: 'buildOpponentIntent', step: 'danger' })).toBe(true);
    expect(inHisVoice({ computer: 'buildOpponentIntent', step: 'name' })).toBe(true);
    expect(inHisVoice({ computer: 'buildOpponentIntent', step: 'theirs' })).toBe(false);
    expect(inHisVoice({ computer: 'moveJob', step: 'yours' })).toBe(true);
  });
});
