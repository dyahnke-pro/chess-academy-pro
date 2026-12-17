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
  // BY STRUCTURE (David 2026-12-17: "fix the not Danya gate"): the computer
  // decides, never the words — a reworded line of one of his computers still
  // speaks, and the persona's own lines always do. Replaces the old step-keyed
  // controls (buildOpponentIntent by step), which read a table that is gone.
  it('a fact speaks by its computer, whatever its words', () => {
    expect(inHisVoice({ computer: 'buildOpponentIntent', text: 'wording nobody has ever used before' })).toBe(true);
    expect(inHisVoice({ computer: 'moveJob', text: 'x' })).toBe(true);
    for (const c of ['mistakeLadder', 'processPraise', 'processCue', 'correctionHabit', 'focusRunner', 'reviewQuestion']) expect(inHisVoice({ computer: c, text: 'x' }), c).toBe(true);
    for (const c of ['cPawnShut', 'kickWaits', 'structureStats', 'routePileOn', 'noRookEntry', 'queenFirstStep']) expect(inHisVoice({ computer: c, text: 'x' }), c).toBe(true);
    // A computer that is not one of his idea types is held, however it is worded.
    expect(inHisVoice({ computer: 'aComputerThatIsNotHis', text: 'lets them play Nxe4, winning a rook for a knight' })).toBe(false);
  });
  it('the words are read only for a line with no computer', () => {
    const src = readFileSync('src/services/hisVoice.ts', 'utf8');
    expect(src).toMatch(/if \(c\) return [^\n]*HIS_COMPUTERS\.has\(c\)/);
    const voice = readFileSync('src/services/voiceService.ts', 'utf8');
    expect(voice).not.toMatch(/isHisIdeaText/);
    expect(voice).toMatch(/opts\?\.computer \? inHisVoice\(\{ computer: opts\.computer \}\)/);
  });
});
