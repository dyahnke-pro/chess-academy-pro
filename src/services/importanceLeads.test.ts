// 🔴🔴 IMPORTANCE DECIDES WHAT IS SAID FIRST (David 2026-12-03: "I want the
// importance to dictate what gets said first").
//
// MEASURED, which is what prompted his ruling (286 notes, nine Sicilian
// speedruns): HIS own first idea is the highest-stakes of all the ideas in that
// note 81% of the time (66/81 where he gives two or more and we can price them)
// against ~45% by chance. We opened on his lead idea 23% of the time and said it
// on average 3.3rd — "your knight isn't really hanging, now it's technique"
// landed at position 13, behind the half-open g-file.
//
// Both cases FAIL on the pre-ruling comparator, which sorted by his step order
// FIRST and ranked stakes only inside a step.
import { describe, it, expect } from 'vitest';
import { NO_STAKES, costStakes } from './factStakes';
import { NO_PROOF } from './proof';
import { composeThought, THOUGHT_ORDER, NOT_LED, type ThoughtFact } from './thoughtComposer';

const FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4';

function fact(over: Partial<ThoughtFact> & Pick<ThoughtFact, 'text' | 'idea'>): ThoughtFact {
  return {
    id: `t:${over.text}`, namesStudentMove: false,
    kind: 'move-job', group: 'move', computer: 'moveJob', step: 'yours', source: 'moveJob',
    squares: [], weight: 60, stakes: NO_STAKES.unmeasured, proof: NO_PROOF.stated,
    thread: { none: 'local' }, seat: 'student', fen: FEN, claims: [`t:${over.text}`], ...over,
  };
}
const say = (facts: ThoughtFact[]): string => composeThought(facts, 'lesson', null, NOT_LED, null).spoken;
const at = (said: string, s: string): number => { const i = said.indexOf(s); return i < 0 ? Number.POSITIVE_INFINITY : i; };

describe('importance decides what is said first', () => {
  it('a big stake in a LATE step leads a small one in an EARLY step', () => {
    // `board` sits five steps behind `yours`, so the old comparator could only
    // ever lead with the knight however little was at stake on it.
    expect(THOUGHT_ORDER.board).toBeGreaterThan(THOUGHT_ORDER.yours);
    const said = say([
      fact({ idea: 'develop', text: 'Your knight comes out.', squares: ['f3'], stakes: costStakes(40) }),
      fact({ idea: 'threat', kind: 'loose-piece', group: 'board', step: 'board', computer: 'findLoosePieces', source: 'boardTeacher',
        text: 'Their knight on c6 is hanging.', squares: ['c6'], stakes: costStakes(500) }),
    ]);
    expect(said, `nothing was said: ${said}`).not.toBe('');
    expect(at(said, 'hanging'), `the 500cp fact did not lead: ${said}`).toBeLessThan(at(said, 'knight comes out'));
  });

  it('the opening name stays the frame and the habit stays the closer', () => {
    // Neither is an idea competing on importance: the name is a once-a-game
    // frame, and G4.5.15 §6 fixes the habit LAST. A 900cp habit may not jump
    // the queue, and an unstaked name may not sink behind the teaching.
    const said = say([
      fact({ idea: 'habit', kind: 'habit', group: 'habit', step: 'habit', computer: 'methodBeat', source: 'methodBeat',
        text: 'Before every move, ask what it leaves behind.', stakes: costStakes(900) }),
      fact({ idea: 'order', kind: 'opening-name', group: 'name', step: 'name', computer: 'openingStory', source: 'openingStory',
        text: 'This game is the Sicilian.', stakes: NO_STAKES.unmeasured }),
      fact({ idea: 'threat', kind: 'loose-piece', group: 'board', step: 'board', computer: 'findLoosePieces', source: 'boardTeacher',
        text: 'Their knight on c6 is loose.', squares: ['c6'], stakes: costStakes(300) }),
    ]);
    expect(at(said, 'Sicilian'), `the name is not the frame: ${said}`).toBeLessThan(at(said, 'c6 is loose'));
    expect(at(said, 'leaves behind'), `the habit is not the closer: ${said}`).toBeGreaterThan(at(said, 'c6 is loose'));
  });
});
