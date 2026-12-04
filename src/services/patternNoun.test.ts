// ONE NAMING OF A PATTERN, IN THE RENDERER (phase 2 of WO-DANYA-BENCH-01,
// 2026-12-04). Measured: of the 305 ideas of Danya's we say without his point,
// 49 are a pattern he names and we only describe — and the naming was written
// three times, each private to a producer and none in the renderer, so a cost
// reason named the fork and every other fact about the same fork did not.
import { describe, it, expect } from 'vitest';
import { patternNoun, patternClause } from './teachingSentence';

describe('the pattern, named', () => {
  it('names a pattern a student can carry to the next board', () => {
    expect(patternNoun('fork')).toBe('a fork');
    expect(patternNoun('pin')).toBe('a pin');
    expect(patternNoun('skewer')).toBe('a skewer');
    // 🔴 THE WORD IS THE ONE TABLE'S, NEVER MINE. This assertion was written
    // twice from my own head — first "a removing the guard" (ungrammatical),
    // then "removing the guard" (a different enum's wording) — and both were
    // wrong. `TACTIC_WORD` words this motif as a noun phrase, so it takes an
    // article like any other.
    expect(patternNoun('removing_the_guard')).toBe('a removing-the-guard tactic');
  });

  it("takes 'an' before a vowel, so the article is never hand-written", () => {
    expect(patternNoun('x_ray')).toMatch(/^an /);
    expect(patternNoun('overloaded_piece')).toMatch(/^an /);
  });

  /** A hanging piece, a promotion and a mate say themselves in the line's own
   *  result ("they win the rook", "it is mate"), so naming them adds a label
   *  and no understanding. `ifTheyPlay` had no gate and said "— a mate". */
  it('names nothing where the line already says it', () => {
    for (const m of ['mate', 'hanging_piece', 'promotion', 'mate_threat', 'none', 'battery']) {
      expect(patternNoun(m), m).toBeNull();
      expect(patternClause(m), m).toBe('');
    }
  });

  it('is empty, never undefined, so a caller can concatenate it bare', () => {
    expect(patternClause(null)).toBe('');
    expect(patternClause(undefined)).toBe('');
    expect(patternClause('fork')).toBe(' — a fork');
  });

  /** The word comes from the ONE vocabulary (`tacticVocabulary.patternWord`),
   *  so a renamed enum cannot drift into a snake_case phrase read aloud. */
  it('never reads a raw enum aloud', () => {
    for (const m of ['fork', 'pin', 'discovered_attack', 'back_rank', 'x_ray', 'zwischenzug']) {
      expect(patternNoun(m), m).not.toMatch(/_/);
    }
  });
});

/** 🔴 THE GATE AND THE WORD READ THE SAME ENUM. `NAMED_PATTERNS` holds
 *  `TacticType` keys, so the word must come from the TacticType table. The
 *  first cut read the TacticPatternType table and said "a piece trap" where
 *  every other motif sentence in the app says "a trapped piece" — the
 *  `discovery` vs `discovered_attack` enum split in a new costume. */
describe('one enum, one word', () => {
  it('says what the rest of the app says for the same motif', () => {
    expect(patternNoun('trapped_piece')).toBe('a trapped piece');
    expect(patternNoun('overloaded_piece')).toBe('an overloaded piece');
    expect(patternNoun('discovered_attack')).toBe('a discovered attack');
    expect(patternNoun('back_rank')).toBe('a back-rank tactic');
  });
});
