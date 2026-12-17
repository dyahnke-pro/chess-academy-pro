// LEARN SPEAKS ON A MOMENT, AND IS QUIET OTHERWISE (David 2026-11-18: "So learn
// narrations are needed only when the player makes an error of some kind …
// And it knows when not to say anything. Like a chess coach." → "Or it can be
// used to reenforce proper move behavior" → "It gets more quiet if you make
// all the right moves. But it speaks on errors"). The old door spoke whatever
// its producers offered on every move: a plan, a board read, their threat
// before the student had moved, the opening's story. Each of these tests fails
// on that door.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NO_PROOF } from './proof';
import { NAMES_NO_MOVE } from './studentMoveNaming';
import { onLearnTurn, type LearnTurnRow } from './coachDecisionEvents';
import { learnMoment, LEARN_MOMENT_LOCK } from './learnTurnDoor';
import { decideTurn, laneFacts, type LaneFixture } from '../test/learnDoorFixtures';
// The door's mechanics, over every lane: which lanes speak in Learn is
// the slot rules' own table (turnSlots.lanes.test.ts).
vi.mock('./turnSlots', async (orig) => ({ ...(await orig<typeof import('./turnSlots')>()), laneMaySpeak: () => true }));


const FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
const fact = (lane: LaneFixture['lane'], text: string, squares: string[], extra: Partial<LaneFixture> = {}): LaneFixture => ({
  lane, text, fen: FEN, squares, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, role: 'teach', ...extra,
});
// A decision's why unit was built unless a test says otherwise (the door holds
// its own why only for a built unit — whyUnit.boards.test.ts).
const turn = (slipCp: number | null, decision: 'only-move' | 'clear-best' | null) =>
  ({ kind: 'late' as const, ply: 7, slipCp, priceSettled: true, price: null, midExchange: null, decision, whyUnit: decision ? 'built' as const : null });

const plan = fact('planArc', 'So the plan: put a rook on the open d-file.', ['d1']);
const read = fact('structureJudgement', 'Their pawn on e5 is the target: nothing of theirs can come up to back it up.', ['e5']);
const threat = fact('threat', 'Watch out: their bishop can take on g5.', ['g5'], { stakes: { points: 1, plies: 1 } });
const reason = fact('movePoint', 'Your knight now hits e5, the pawn their knight on c6 guards.', ['f3', 'e5', 'c6'], { ownMoveReason: true });
const verdict = fact('mistake', 'Your move was a mistake: it let them take on e4.', ['e4']);

function heldWhy(run: () => void): Record<string, string> {
  const rows: LearnTurnRow[] = [];
  const off = onLearnTurn((r) => rows.push(r));
  try { run(); } finally { off(); }
  return rows.at(-1)?.heldWhy ?? {};
}

describe('the turn\'s moment', () => {
  it('a turn with no correction and no decision is quiet', () => {
    expect(learnMoment(turn(null, null), laneFacts([plan, read]))).toBe('quiet');
    expect(learnMoment(turn(null, 'only-move'), laneFacts([plan]))).toBe('decision');
    expect(learnMoment(turn(140, null), laneFacts([plan]))).toBe('correction');
    // The grade's own verdict makes it a correction whatever the price said.
    expect(learnMoment(turn(null, null), laneFacts([verdict]))).toBe('correction');
  });

  // THE MOMENT LOCK IS ON (COACH-PERSONA §3, David 2026-12-17: "build it"):
  // Learn speaks on three kinds of turn — a mistake, a real decision answered
  // well, a turning point — and a calm move says nothing.
  it('the lock is on: a calm move says nothing', () => {
    expect(LEARN_MOMENT_LOCK).toBe(true);
    let spoke: string[] = [];
    const why = heldWhy(() => { spoke = decideTurn([plan, read, threat, reason], '', undefined, null, null, false, turn(null, null)).spoke; });
    expect(spoke).toEqual([]);
    expect(why.planArc).toBe('quiet-turn');
    expect(why.structureJudgement).toBe('quiet-turn');
    expect(why.threat).toBe('quiet-turn');
    expect(why.movePoint).toBe('quiet-turn');
  });

  // FIX C: a right move at a real decision says its ONE why — the why unit
  // (the mistake turn's decisionWhy); the door holds its own reason lanes.
  it('a right move at a real decision: the door holds its reason for the why unit', () => {
    let spoke: string[] = [];
    const why = heldWhy(() => { spoke = decideTurn([plan, read, threat, reason], '', undefined, null, null, false, turn(null, 'clear-best')).spoke; });
    expect(spoke).toEqual([]);
    expect(why.movePoint).toBe('why-unit');
  });

  // FIX C step 1 (2026-12-17): the verdict is the ladder's (one producer of
  // the correction); the door says only the danger still on the board. Was:
  // the door spoke the verdict too, and the page then dropped the ladder.
  it('an error: the ladder owns the verdict, the door says the danger that costs something now', () => {
    let spoke: string[] = [];
    const why = heldWhy(() => { spoke = decideTurn([verdict, threat, plan], '', undefined, null, null, false, turn(140, null)).spoke; });
    expect(spoke).not.toContain('mistake');
    expect(why.mistake).toBe('ladder-owns');
    expect(spoke).toContain('threat');
    expect(spoke).not.toContain('planArc');
  });

  it('a phase change, their new plan and an only-move moment speak on any turn', () => {
    const phase = fact('phase', 'The opening is over: both sides are castled and the middlegame starts.', []);
    const theirPlan = fact('planArc', 'Their plan is taking shape: the knight is heading for d4.', ['d4'], { claims: ['plan:opponent:knight-d4:emerge'] });
    const slowDown = fact('positionFacts', 'Critical moment: only one move keeps your edge here.', ['e4'], { factKind: 'key-moment', stakes: { points: 2, plies: 0 } });
    // Each on its own turn: on one turn the thought keeps one of them.
    for (const [f, lane] of [[phase, 'phase'], [theirPlan, 'planArc'], [slowDown, 'positionFacts']] as const) {
      expect(decideTurn([f], '', undefined, null, null, false, turn(null, null)).spoke).toEqual([lane]);
    }
    // The student's own plan is not one of them.
    const own = decideTurn([plan], '', undefined, null, null, false, turn(null, null)).spoke;
    expect(own).toEqual([]);
  });
});

describe('the Learn page names the decision from the grade, never on a recapture', () => {
  it('turnDecision reads the grade\'s reason and skips a fault and a recapture', () => {
    const page = readFileSync('src/components/Coach/CoachTeachPage.tsx', 'utf8');
    expect(page).toMatch(/turnDecision = grade && !grade\.fault && !isRecapture && \(grade\.reason === 'only-move' \|\| grade\.reason === 'clear-best'\)/);
    // Every wave of the turn carries it.
    expect(page).toMatch(/kind: 'late'[^}]*decision: turnDecision/);
    expect(page).toMatch(/kind: 'instant'[^}]*decision: args\.decision/);
  });

  // THE OPENING IS NAMED ON A QUIET TURN (David 2026-11-21: "No opening
  // identified in learn?" → "yes"): the name when it is known, and the settled
  // name once where the game leaves book (the lane's own say-once rule). A game
  // of book moves is all quiet turns, so the quiet rule held the name every move.
  it('the opening name speaks on a quiet turn', () => {
    const name = fact('opening', 'This game is the Sicilian Defense: Accelerated Dragon.', [], { claims: ['opening-name:Sicilian Defense: Accelerated Dragon'] });
    expect(decideTurn([name], '', undefined, null, null, false, turn(null, null)).spoke).toEqual(['opening']);
    // …and only the name: the rest stays quiet.
    const withPlan = decideTurn([name, plan], '', undefined, null, null, false, turn(null, null)).spoke;
    expect(withPlan).toEqual(['opening']);
  });

  // THE IDENTITY IS NOT SMUGGLED IN WITH THE NAME (2026-11-21): the page glued
  // the opening's identity onto the name's line, and the name's lane speaks on
  // any turn — so every calm book move that named the opening also said what
  // the opening is about, which the door holds on a quiet turn. The identity
  // is its own fact on its own lane, and the door decides it.
  it('the identity is its own fact: held on a quiet turn beside the name', () => {
    const name = fact('opening', 'This game is the Scandinavian Defense.', [], { claims: ['opening-name:Scandinavian Defense'] });
    const identity = fact('openingIdentity', 'Black hits the e4-pawn at once and brings the queen out early.', ['d5', 'e4']);
    let spoke: string[] = [];
    const why = heldWhy(() => { spoke = decideTurn([name, identity], '', undefined, null, null, false, turn(null, null)).spoke; });
    expect(spoke).toContain('opening');
    expect(spoke).toEqual(['opening']);
    expect(why.openingIdentity).toBe('quiet-turn');
    // The row names which lanes spoke under the any-moment rule, so the audit
    // reads the rule off the door instead of keeping its own copy.
    const rows: LearnTurnRow[] = [];
    const off = onLearnTurn((r) => rows.push(r));
    try { decideTurn([name, identity], '', undefined, null, null, false, turn(null, null)); } finally { off(); }
    expect(rows.at(-1)?.spokeAnyMoment).toEqual(['opening']);
    const page = readFileSync('src/components/Coach/CoachTeachPage.tsx', 'utf8');
    // The name's line is the name alone, never the name with a story read glued on.
    expect(page).toMatch(/announceLine = announce;/);
    expect(page).not.toMatch(/announceLine = `\$\{announce\} /);
    expect(page).not.toMatch(/identityRidesName/);
  });
});


// FIX A + K (the slots, 2026-12-17): a decision turn fills its `why` slot with
// one reason and says nothing outside a slot; the row names every slot.
describe('the Learn slots', () => {
  it('a decision\'s why slot is the why unit\'s; the row records every slot, filled or why empty', () => {
    const rows: LearnTurnRow[] = [];
    const off = onLearnTurn((r) => rows.push(r));
    try { decideTurn([plan, read, threat, reason], '', undefined, null, null, false, turn(null, 'clear-best')); } finally { off(); }
    const row = rows.at(-1)!;
    expect(row.slots?.why).toBe('why-unit');
    expect(row.slots?.theirMove).toMatch(/^empty:/);
    expect(row.words).toBe(0);
    expect(row.heldWhy.planArc).toBe('not-in-slot');
  });
});

// FIX C step 1 — THE LADDER OWNS THE CORRECTION. The door builds no second
// correction (its theirMove / allowed / habit slots are the ladder's), and the
// page always says the ladder's line on a correction: today it was skipped
// whenever the door had spoken first (`trackAStarted`).
describe('the ladder owns the correction', () => {
  it('the row marks the correction slots as the ladder\'s; the page never drops the ladder line', () => {
    const habit = fact('mistakeHabit', 'Before every move, ask what their last move threatens.', []);
    const rows: LearnTurnRow[] = [];
    const off = onLearnTurn((r) => rows.push(r));
    try { decideTurn([verdict, habit, threat], '', undefined, null, null, false, turn(140, null)); } finally { off(); }
    const row = rows.at(-1)!;
    expect(row.slots?.allowed).toBe('ladder');
    expect(row.slots?.habit).toBe('ladder');
    expect(row.slots?.theirMove).toBe('ladder');
    expect(row.heldWhy.mistakeHabit).toBe('ladder-owns');
    const page = readFileSync('src/components/Coach/CoachTeachPage.tsx', 'utf8');
    expect(page).toMatch(/if \(yoursText && \(turn\.ladder \|\| turn\.decisionWhy\?\.unit \|\| !trackAStarted\)\)/);
  });
});
