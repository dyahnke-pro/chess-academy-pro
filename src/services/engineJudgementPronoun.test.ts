// "It is dicey for they" (heard on -FRuDd_oXz4 ply 38): after "for" and "keep"
// the opponent is "them", whichever wording the board's key rotates to.
import { describe, it, expect } from 'vitest';
import { renderEngineJudgement } from './teachingSentence';

const keys = Array.from({ length: 12 }, (_, i) => `board-${i}`);

describe('engine judgements: the opponent after a preposition is "them"', () => {
  it('dicey, said of the opponent', () => {
    for (const k of keys) {
      const t = renderEngineJudgement({ kind: 'choice', verdict: 'dicey', side: 'b', moves: ['exf4'] }, 'w', k);
      expect(t).not.toMatch(/\b(for|keep) they\b/);
    }
    expect(keys.some((k) => renderEngineJudgement({ kind: 'choice', verdict: 'dicey', side: 'b', moves: ['exf4'] }, 'w', k).startsWith('It is dicey for them: exf4'))).toBe(true);
  });
  it('many good moves, said of the opponent', () => {
    for (const k of keys) {
      const t = renderEngineJudgement({ kind: 'choice', verdict: 'many-good', side: 'b', moves: ['Re8', 'Rb8', 'a5'] }, 'w', k);
      expect(t).not.toMatch(/\b(for|keep) they\b/);
      expect(t).toMatch(/keep them clearly/);
    }
  });
  it('control: said of the student it is "you"', () => {
    for (const k of keys) {
      const t = renderEngineJudgement({ kind: 'choice', verdict: 'dicey', side: 'w', moves: ['Qf3'] }, 'w', k);
      expect(t).not.toMatch(/dicey for them/);
      expect(t).toMatch(/dicey (for you|spot)/);
    }
  });
});
