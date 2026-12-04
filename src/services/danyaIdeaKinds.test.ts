/**
 * THE ONE IDEA VOCABULARY the benchmark scores in, and the rule that our side's
 * ideas come from the PRODUCER rather than from reading our prose (David
 * 2026-12-04: "We aren't going word for word").
 *
 * The case that forced it is the first test below: his sentence about a bishop
 * aimed down the long diagonal at the centre, against the coach's line about
 * the same bishop on the same squares, scored a MISSED `center` idea because
 * the coach never types the word "centre".
 */
import { describe, it, expect } from 'vitest';
import { factIdeas, covers, ideasInText, type Idea } from './danyaIdeaKinds';

const idea = (kind: string, ...squares: string[]): Idea => ({ kind: kind as Idea['kind'], squares: new Set(squares) });

describe('factIdeas — our side is scored by what the producer states', () => {
  it('credits an idea the coach words differently from him', () => {
    // His: "aimed straight down the long diagonal at White's centre."
    const his = idea('center', 'g7');
    // Ours, in prose: no "centre" anywhere — this is the miss the regex read.
    const prose = ideasInText('You put the bishop on g7, on the long diagonal. Your bishop joins the knight on c6 against their knight on d4.', 'g7');
    expect(covers(prose, his)).toBe(false);
    // Ours, as the producer states it: the fact says its idea is `center`.
    const kept = factIdeas([{ idea: 'center', squares: ['g7', 'd4'] }], 'g7');
    expect(covers(kept, his)).toBe(true);
  });

  it('a fact with no squares is about the move it was computed on', () => {
    expect(factIdeas([{ idea: 'develop', squares: [] }], 'f3')).toEqual([{ kind: 'develop', squares: new Set(['f3']) }]);
  });

  it('a targeted kind still needs the square — a fact about another one is a different claim', () => {
    const kept = factIdeas([{ idea: 'threat', squares: ['e5'] }], 'e5');
    expect(covers(kept, idea('attack', 'e5'))).toBe(true);
    expect(covers(kept, idea('attack', 'h7'))).toBe(false);
  });

  it('one IdeaKind can state two of his kinds', () => {
    expect(factIdeas([{ idea: 'win-material', squares: ['d4'] }], 'd4').map((i) => i.kind)).toEqual(['capture', 'material']);
  });

  it('the prose half is not dropped: a line is an idea no single fact labels', () => {
    const prose = ideasInText('If they take on d5, then you recapture with the knight and the file opens.', 'd5');
    expect(prose.some((i) => i.kind === 'line')).toBe(true);
    expect(factIdeas([], 'd5')).toEqual([]);
  });
});
