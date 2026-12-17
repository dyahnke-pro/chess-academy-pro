// THE THOUGHT (WO-THINK-01, David 2026-10-29: "the coach thinks out loud for
// the student, the way Danya does … One thread, never a stack"). A Learn turn
// is one thought said in his order — what your move changed, what theirs
// changed, the choices, "not yet", the idea on the board, the habit — and each
// step says one thing. The prod Learn tape of 2026-10-29 averaged 102 words a
// move: every fact a producer marked as teaching was "important", so a turn
// stacked "don't cash in on g4 yet", "nothing attacks f7 yet", "a pawn break is
// ready now" and "their knight sits in front of c2" in one breath.
import { describe, it, expect, vi } from 'vitest';
import { NO_PROOF } from './proof';
import { NAMES_NO_MOVE } from './studentMoveNaming';
import { costStakes } from './factStakes';
import { thoughtStepOf, LEARN_LANES, STORY_LANE, type LearnLane } from './learnTurnDoor';
import { STORY_KIND, type StoryBeat } from './openingStory';
import { BOARD_COMPUTERS } from './boardComputers';
import { decideTurn, type LaneFixture } from '../test/learnDoorFixtures';
import { onLearnTurn } from './coachDecisionEvents';
// The door's mechanics, tested over every lane: which lanes speak in Learn is
// the slot rules' own table (turnSlots.lanes.test.ts).
vi.mock('./turnSlots', async (orig) => ({ ...(await orig<typeof import('./turnSlots')>()), laneMaySpeak: () => true }));


const FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
// The thought's mechanics run with no moment (OPEN: the slots of fix A do not
// apply — they are tested in learnMoment.test); a slip is still tested on a
// correction turn (`{ ...LATE, slipCp }`).
const OPEN = null;
const LATE = { kind: 'late' as const, ply: 14, slipCp: 0, priceSettled: true, price: null, midExchange: null, decision: null };

function fact(lane: LearnLane, text: string, squares: readonly string[], extra: Partial<LaneFixture> = {}): LaneFixture {
  return { lane, text, fen: FEN, squares, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, role: 'teach', ...extra };
}

describe('the thought: one thread for the move to come', () => {
  it('four ideas about four different squares: the most valuable speaks, the rest wait', () => {
    const d = decideTurn([
      fact('notYetPlayed', 'The guard on that pawn can wait, the piece comes out first.', ['f7', 'f1']),
      fact('positionFacts', 'The capture can wait while it ties them up.', ['g4'], { factKind: 'not-yet' }),
      fact('positionFacts', 'A pawn break is ready now.', ['c5'], { factKind: 'speedrun-read' }),
      fact('structureJudgement', 'That pawn cannot come up to back up the center.', ['c3', 'c2', 'd4']),
    ], undefined, undefined, null, null, false, OPEN);
    // The most valuable is HIS (2026-11-05, `deciderWeights`): of these, the
    // live read of what the position wants now ("a pawn break is ready") is
    // what he says most often when the coach has it to say (measured on his
    // replayed Learn games) — so it leads the one thread, and the rest wait.
    // One idea, never four.
    expect(d.spoke).toEqual(['positionFacts']);
    expect(d.pkg.kept).toHaveLength(1);
  });

  it('an idea that shares the thread\'s square speaks as its support, one a step', () => {
    const d = decideTurn([
      fact('rejectedTempting', 'Taking right away fails: the knight is trapped there.', ['d4', 'b3']),
      fact('structureJudgement', 'That square is the weak point of their structure.', ['d4']),
      fact('openingIdea', 'The break masters go for is on the queenside.', ['b5']),
    ], undefined, undefined, null, null, false, OPEN);
    expect(d.spoke).toEqual(['rejectedTempting', 'structureJudgement']);
  });

  it('news in its own right still speaks: a fact with a piece at stake is never held for the thread', () => {
    const d = decideTurn([
      fact('tactic', 'There is a fork winning a rook.', ['c7', 'a8', 'e8'], { stakes: { points: 5, plies: 1 } }),
      fact('structureJudgement', 'That pawn cannot come up to back up the center.', ['c3', 'c2', 'd4']),
      fact('playedConcept', 'A second piece is hanging on the other wing.', ['h4'], { stakes: { points: 3, plies: 1 } }),
    ], undefined, undefined, null, null, false, OPEN);
    expect(d.spoke).toEqual(['tactic', 'playedConcept']);
  });

  it('an earlier wave\'s idea anchors the next wave: a new unrelated idea waits', () => {
    const instant = decideTurn([
      fact('tactic', 'There is a pin to pile on.', ['a5', 'c3', 'e1']),
    ], undefined, undefined, null, null, false, { ...LATE, kind: 'instant' });
    expect(instant.lead?.thread).toEqual(['a5', 'c3', 'e1']);
    const late = decideTurn([
      fact('planArc', 'The plan is to go after their weak pawns.', ['b2']),
      fact('structureJudgement', 'The pinned piece cannot be helped by a pawn.', ['c3']),
    ], undefined, undefined, instant.lead, null, false, OPEN);
    expect(late.spoke).toEqual(['structureJudgement']);
  });
});

describe('the shared set: one computer, one voice a turn', () => {
  it('a shared fact whose computer a Learn lane offers is held by the door, and the row says why', () => {
    let row: { heldWhy: Record<string, string> } | null = null;
    const off = onLearnTurn((r) => { row = r as unknown as { heldWhy: Record<string, string> }; });
    const d = decideTurn([
      fact('tactic', 'There is a fork winning a rook.', ['c7', 'a8', 'e8'], { computer: 'desperadoAt', stakes: { points: 5, plies: 1 } }),
      fact('thought', 'The knight can fork the king and rook on c7.', ['c7', 'a8', 'e8'], { computer: 'desperadoAt', stakes: { points: 5, plies: 1 } }),
    ], undefined, undefined, null, null, false, OPEN);
    off();
    expect(d.spoke).toEqual(['tactic']);
    expect(row!.heldWhy.thought).toBe('lane-said');
  });
  it('a shared fact from a computer no lane offers is the door\'s to weigh as any other', () => {
    let row: { heldWhy: Record<string, string> } | null = null;
    const off = onLearnTurn((r) => { row = r as unknown as { heldWhy: Record<string, string> }; });
    decideTurn([
      fact('thought', 'The knight can fork the king and rook on c7.', ['c7', 'a8', 'e8'], { computer: 'desperadoAt', stakes: { points: 5, plies: 1 } }),
    ], undefined, undefined, null, null, false, OPEN);
    off();
    expect(row!.heldWhy.thought).not.toBe('lane-said');
  });
});

describe('the thought: one reason for each move, whichever computer gave it', () => {
  it('three reasons for the student\'s move: the most valuable speaks', () => {
    const d = decideTurn([
      fact('movePoint', 'That took their last defender away.', ['g4']),
      fact('timing', 'It works now because their bishop has left.', ['f1']),
      fact('recapture', 'Taking back with the knight keeps the file closed.', ['d4']),
    ], undefined, undefined, null, null, false, OPEN);
    // One reason, the most valuable by his rates: he explains how a piece
    // takes back far more often than "it works now because…" (2026-11-05).
    expect(d.spoke).toEqual(['recapture']);
  });

  it('their move: one reason and one verdict, never three readings of it', () => {
    const d = decideTurn([
      fact('theirPurpose', 'Their move frees their bishop.', ['c1']),
      fact('theirIntent', 'Their move prepares a jump to g5.', ['g5']),
      fact('theirMoveCost', 'Their move leaves a hole for your knight.', ['e4']),
      fact('gap', 'Their move left their pawn without a guard.', ['b2']),
    ], undefined, undefined, null, null, false, OPEN);
    expect(d.spoke).toEqual(['theirPurpose', 'theirMoveCost']);
  });

  // FIX A (the slots, 2026-12-17): a correction says ONE cause. FIX C step 1:
  // that cause is the ladder's (one producer, mistakeLadder.boards.test); the
  // door holds the verdict and its other readings as the ladder's.
  it('a slip says one cause: the verdict and its other readings are the ladder\'s', () => {
    const d = decideTurn([
      fact('mistake', 'That was a mistake.', ['d6'], { stakes: costStakes(300) ?? undefined }),
      fact('drawback', 'It left the pawn behind it without a guard.', ['f6'], { stakes: costStakes(50) ?? undefined }),
      fact('fundamental', 'The same piece moved twice in the opening.', ['e7'], { stakes: costStakes(100) ?? undefined }),
    ], undefined, undefined, null, null, false, { ...LATE, slipCp: 300 });
    expect(d.spoke).toEqual([]);
    expect(d.held).toContain('mistake');
  });
});

describe('the thought is said in his order', () => {
  it('your move, their move, the board, the verdict, the habit — whatever leads on value', () => {
    const d = decideTurn([
      fact('blunderCheck', 'Blunder check before you let go of a piece.', ['b7'], { stakes: costStakes(300) ?? undefined }),
      fact('character', 'The position is tactical now.', []),
      fact('planArc', 'The plan is to go after their king.', ['e1'], { stakes: { points: 2, plies: 1 } }),
      fact('theirPurpose', 'Their move frees their bishop.', ['c1']),
      fact('movePoint', 'That took their last defender away.', ['g4']),
    ], undefined, undefined, null, null, false, OPEN);
    const order = d.pkg.kept.map((k) => k.text.split(' ').slice(0, 3).join(' '));
    expect(order).toEqual(['That took their', 'Their move frees', 'The plan is', 'The position is', 'Blunder check before']);
  });

  it('danger speaks first, before the move\'s own reason', () => {
    const d = decideTurn([
      fact('movePoint', 'That took their last defender away.', ['g4']),
      fact('threat', 'Your knight is attacked.', ['c6'], { stakes: { points: 3, plies: 1 } }),
    ], undefined, undefined, null, null, false, OPEN);
    expect(d.pkg.kept.map((k) => k.text.split(' ')[0])).toEqual(['Your', 'That']);
  });
});

describe('every lane and every clause kind answers which step it says', () => {
  it('the one group table places the facts by what they are about', () => {
    expect(thoughtStepOf('theirIntent')).toBe('theirs');
    expect(thoughtStepOf('heldMove')).toBe('yours');
    expect(thoughtStepOf('notYetPlayed')).toBe('notYet');
    expect(thoughtStepOf('positionFacts', 'deliberation')).toBe('choices');
    expect(thoughtStepOf('positionFacts', 'rule')).toBe('yours');
    expect(thoughtStepOf('positionFacts', 'not-a-kind')).toBe('board');
    expect(thoughtStepOf('phase', 'not-yet')).toBe('notYet');
  });

  it('a lane fed by a registry computer speaks that computer\'s kind (WO-STORY-MATRIX-01 P1-4)', () => {
    const fed: Array<[LearnLane, keyof typeof BOARD_COMPUTERS]> = [
      ['moveOrder', 'enablingMove'], ['bookMove', 'bookMove'], ['priorityFirst', 'priorityFirst'], ['prophylaxis', 'prophylaxis'],
      ['countMethod', 'countMethod'], ['lastTimeHere', 'lastTimeHere'], ['sameAsLastTime', 'lastTimeHere'],
    ];
    for (const [lane, id] of fed) expect(LEARN_LANES[lane].factKind, lane).toBe(BOARD_COMPUTERS[id].kind);
  });

  it('every story beat is said under its producer\'s kind, on Learn as on Review', () => {
    for (const beat of Object.keys(STORY_KIND) as StoryBeat[]) {
      expect(LEARN_LANES[STORY_LANE[beat]].factKind, beat).toBe(STORY_KIND[beat]);
    }
  });

  it('the listed placements: each story beat by what it is about, the book move is the name, the move order is "not yet"', () => {
    expect(thoughtStepOf(STORY_LANE.identity)).toBe('name');
    expect(thoughtStepOf(STORY_LANE['structure-cost'])).toBe('yours');
    for (const beat of ['their-setup', 'consequence'] as StoryBeat[]) expect(thoughtStepOf(STORY_LANE[beat]), beat).toBe('theirs');
    for (const beat of ['branch-choice', 'structure-paid', 'character', 'key-break', 'horizon-plan'] as StoryBeat[]) expect(thoughtStepOf(STORY_LANE[beat]), beat).toBe('board');
    expect(thoughtStepOf('bookMove')).toBe('name');
    expect(thoughtStepOf('moveOrder')).toBe('notYet');
    expect(thoughtStepOf('prophylaxis')).toBe('notYet');
    expect(thoughtStepOf('captureChoice')).toBe('choices');
    // The live clause `timing` (orderReads: develop first, hold the pin, the
    // capture too early) is "not yet"; Learn's `timing` lane is the student's
    // own move working now — a reason for the move.
    expect(thoughtStepOf('positionFacts', 'timing')).toBe('notYet');
    expect(thoughtStepOf('timing')).toBe('yours');
  });
});

describe('the thought: the habit closes the turn (WO-ONE-COACH-01)', () => {
  // FIX C step 1: the loss and its habit are the ladder's (its spoken order:
  // their move, what yours allowed, the habit — turnSlots.SPOKEN_ORDER); the
  // door says only the board's news.
  it("a mistake's loss and habit are the ladder's; the door says the board's news", () => {
    const d = decideTurn([
      fact('mistakeHabit', 'Next time: before taking a free pawn, ask why they let you.', [], { claims: ['method:mistake-turn'] }),
      fact('mistake', 'That took the pawn on f7, but the king takes back — you lose a bishop for a pawn.', ['f7'], { stakes: { points: 2, plies: 1 } }),
      fact('tactic', 'And now their knight can fork your king and rook.', ['c2', 'e1', 'a1'], { stakes: { points: 5, plies: 2 } }),
    ], undefined, undefined, null, null, false, { ...LATE, slipCp: 200 });
    expect(d.spoke).toEqual(['tactic']);
  });
});

describe('the thought: one habit a turn, and it is the mistake\'s own', () => {
  // FIX C step 1: on a correction the habit is the ladder's rung 6 (chosen by
  // the kind of mistake); the door says no habit lane at all.
  it('on a correction the door says no habit: the ladder\'s is the one', () => {
    const d = decideTurn([
      fact('mistake', 'That took the pawn on f7, but the king takes back — you lose a bishop for a pawn.', ['f7'], { stakes: { points: 2, plies: 1 } }),
      fact('blunderCheck', 'Blunder check before you let go of a piece: run CCT for them.', ['f7'], { claims: ['method:blunder-check'], stakes: { points: 3, plies: 1 } }),
      fact('mistakeHabit', 'Next time: before taking a free pawn, ask why they let you.', [], { claims: ['method:mistake-turn'] }),
    ], undefined, undefined, null, null, false, { ...LATE, slipCp: 200 });
    expect(d.spoke).not.toContain('mistakeHabit');
    expect(d.spoke).not.toContain('blunderCheck');
  });
});

describe('the turn names its moment (WO-COACH-NEXT-TO-YOU-01 C1)', () => {
  const rowOf = (facts: LaneFixture[]): import('./coachDecisionEvents').LearnTurnRow => {
    let row: import('./coachDecisionEvents').LearnTurnRow | null = null;
    const off = onLearnTurn((r) => { row = r; });
    try { decideTurn(facts, undefined, undefined, null, null, false, OPEN); } finally { off(); }
    if (!row) throw new Error('no learn-turn row');
    return row;
  };
  it('a danger is the question before the student\'s move', () => {
    const r = rowOf([
      fact('movePoint', 'That took their last defender away.', ['g4']),
      fact('threat', 'Your knight is attacked.', ['c6'], { stakes: { points: 3, plies: 1 } }),
    ]);
    expect(r.moment).toBe('question');
    expect(r.readTheirMove).toBe(false);
  });
  it('a plan for the move to come is the build, and their move read beside it is the first step', () => {
    const r = rowOf([
      fact('theirPurpose', 'Their move frees their bishop.', ['c1']),
      fact('planArc', 'The plan is to go after their king.', ['e1'], { stakes: { points: 2, plies: 1 } }),
    ]);
    expect(r.moment).toBe('build');
    expect(r.readTheirMove).toBe(true);
  });
  it('the moves weighed for the next decision are the question; nothing forward said is no moment', () => {
    expect(rowOf([fact('rejectedTempting', 'Taking right away fails: the knight is trapped there.', ['d4', 'b3'])]).moment).toBe('question');
    expect(rowOf([fact('movePoint', 'That took their last defender away.', ['g4'])]).moment).toBeNull();
  });
});
