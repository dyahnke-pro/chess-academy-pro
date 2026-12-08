import { readFileSync } from 'node:fs';
import { NO_STAKES } from './factStakes';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setTypeSelectForTests } from './danyaTypes';

// These cases test the composer's own mechanics (order, holds, say-once) on
// hand-built facts, not the decider: they run behind the old door. The type
// decider has its own gate (`danyaTypes.gate.test.ts`).
beforeAll(() => setTypeSelectForTests('old'));
afterAll(() => setTypeSelectForTests(null));
import { composeThought, type ThoughtFact, type ThoughtRecord, NOT_LED, SOURCE_DEPTH, IDEA_DEPTH, factDepth, IDEA_TIER, fundamentalsHeld, IDEA_SKILL } from './thoughtComposer';
import { IDEA_FAMILY } from './ideaKind';
import { NO_PROOF } from './proof';
import policy from '../data/thought-policy.json';

const FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4';

function fact(over: Partial<ThoughtFact> & Pick<ThoughtFact, 'text' | 'idea'>): ThoughtFact {
  return {
    id: `t:${over.text}`, namesStudentMove: false,
    kind: 'move-job', group: 'move', computer: 'moveJob', step: 'yours', source: 'moveJob', squares: [], weight: 60, stakes: NO_STAKES.unmeasured, proof: NO_PROOF.stated, thread: { none: 'local' },
    seat: 'student', fen: FEN, claims: [`t:${over.text}`], ...over,
  };
}
const said = (facts: ThoughtFact[], record: ThoughtRecord | null = null): string => composeThought(facts, 'lesson', null, NOT_LED, record).spoken;
/** A chat answer says every job the move has (the student asked); a lesson and
 *  Review say only what is in his voice (`inHisVoice`, David 2026-12-04). The
 *  composer's grouping of several jobs is tested where several jobs speak. */
const saidChat = (facts: ThoughtFact[], record: ThoughtRecord | null = null): string => composeThought(facts, 'chat', null, NOT_LED, record).spoken;

/** The record's states as the one shortener's levels (green silent, short short). */
const levelsOf = (states: Record<string, string>): Map<string, 'short' | 'silent'> =>
  new Map(Object.entries(states).flatMap(([k, v]): Array<[string, 'short' | 'silent']> => (v === 'green' ? [[k, 'silent']] : v === 'short' ? [[k, 'short']] : [])));

describe('the one composer (WO-ONE-COACH-01)', () => {
  // Learn's think pause ("question ‖ answer") belongs to Learn's live turn: a
  // composed thought says the question and its answer as one line (a How-to-
  // think step said "What's the priority here? ‖ Their pawn on a4…").
  it('never says the think-pause mark', () => {
    const out = said([fact({ idea: 'weakness', text: "What's the priority here? \u2016 Their pawn on a4 is isolated. \u2016" })]);
    expect(out).not.toContain('\u2016');
    expect(out.startsWith("What's the priority here?")).toBe(true);
  });

  it('says the steps in his order, whatever order the facts arrive in', () => {
    const out = said([
      fact({ step: 'choices', idea: 'choice', text: 'Most people play Bc4 here, and it walks into a fork.' }),
      fact({ step: 'yours', idea: 'develop', text: 'You play Bb5 — it develops the bishop.' }),
    ]);
    expect(out.indexOf('Bb5')).toBeLessThan(out.indexOf('Bc4'));
  });

  it('one idea on one square is said once, by the fact worth more', () => {
    const out = composeThought([
      fact({ idea: 'prevent', text: 'You play h3 — it takes the g4 square away from their bishop.', squares: ['g4'], weight: 60, source: 'boardTeacher' }),
      fact({ idea: 'prevent', text: 'You play h3 — it keeps their bishop off g4, where it would pin your knight on f3.', squares: ['g4', 'f3'], weight: 70 }),
    ], 'lesson', null, NOT_LED, null);
    expect(out.spoken).toBe('You play h3 — it keeps their bishop off g4, where it would pin your knight on f3.');
    expect(out.held.map((h) => h.why)).toContain('same-idea');
  });

  // EVERY VERIFIED FIND IS SAID (David 2026-11-12): no floor, no gap, no news
  // margin, no count of jobs.
  it('a further job speaks behind the lead whatever its weight', () => {
    const lead = fact({ idea: 'prevent', text: 'You play h3 — it keeps their bishop off g4.', squares: ['g4'], weight: 70 });
    const faint = fact({ idea: 'king-safety', text: 'You play h3 — it makes luft.', alsoText: 'It also makes luft.', weight: 1 });
    expect(saidChat([lead, faint])).toBe('You play h3 — it keeps their bishop off g4. It also makes luft.');
  });
  it('a move says every job it has', () => {
    const lead = fact({ idea: 'outpost', text: 'You play Bf6 — it lands on the f6 outpost.', squares: ['f6'], weight: 80 });
    const mate = fact({ idea: 'threat', text: 'You play Bf6 — it threatens Qg7#.', alsoText: 'It also threatens Qg7#.', squares: ['g7'], weight: 75 });
    const rook = fact({ idea: 'diagonal', text: 'You play Bf6 — it opens the long diagonal.', alsoText: 'It also opens the long diagonal.', squares: ['a1'], weight: 70 });
    const out = composeThought([lead, mate, rook], 'chat', null, NOT_LED, null);
    expect(out.held).toEqual([]);
    expect(out.kept.map((f) => f.kind)).toEqual(['move-job', 'two-jobs', 'two-jobs']);
  });

  // HOW DEEP A FACT SITS (David 2026-11-12: "The obvious facts I want at the
  // bottom of the list" / "second and third order consequences weighted heavily").
  it('an obvious fact comes after one that says why, whatever their raw weights', () => {
    const obvious = fact({ source: 'fundamental', idea: 'develop', text: 'You play Nc3 — it develops into the game.', alsoText: 'It also develops into the game.', squares: [], weight: 95 });
    const why = fact({ source: 'moveJob', idea: 'guard', text: 'You play Nc3 — it guards your pawn on e4.', alsoText: 'It also guards your pawn on e4.', squares: ['e4'], weight: 40 });
    expect(saidChat([obvious, why])).toBe('You play Nc3 — it guards your pawn on e4. It also develops into the game.');
  });
  it('a hidden consequence on the same squares is never folded into the plainer fact', () => {
    const guard = fact({ idea: 'guard', text: 'You play d6 — it adds a guard to your pawn on e5.', squares: ['e5'], weight: 64 });
    const deep = fact({ source: 'deepFact', idea: 'set-up', text: 'You play d6 — then Nxe5 drops a piece.', alsoText: 'Then Nxe5 drops a piece.', squares: ['e5'], weight: 50 });
    const out = composeThought([guard, deep], 'lesson', null, NOT_LED, null);
    expect(out.kept.map((f) => f.id).sort()).toEqual([guard.id, deep.id].sort());
  });
  it('an obvious idea that names what it acts on says why', () => {
    const named = fact({ source: 'fundamental', idea: 'develop', text: 'You play Nf3 — it develops into the game, attacking the pawn on e5.', squares: ['e5'], weight: 60 });
    const bare = fact({ source: 'fundamental', idea: 'develop', text: 'You play Nf3 — it develops.', squares: [], weight: 60 });
    expect(factDepth(named)).toBe('why');
    expect(factDepth(bare)).toBe('obvious');
  });
  it('a square merely taken from a piece is the move\'s face; a stopped pin is a consequence', () => {
    // The fundamentals' reading is "why"; a stop of a pin, kick or fork is hidden.
    const taken = fact({ source: 'fundamental', idea: 'prevent', text: 'You play e6 — it takes d5 from their bishop.', squares: ['d5'] });
    const stop = fact({ source: 'prophylaxis', idea: 'prevent', text: 'You play h3 — it takes away g4: Bg4 would pin your knight on f3.', squares: ['g4', 'f3'] });
    const out = composeThought([taken, stop], 'lesson', null, NOT_LED, null);
    expect(out.kept.map((f) => f.id).sort()).toEqual([taken.id, stop.id].sort());
  });

  it('a line that only restates the move never leads a step another fact explains', () => {
    const out = said([
      fact({ idea: 'develop', text: 'You play Nbd2 — it brings your knight out.', weight: 80, restates: true }),
      fact({ idea: 'route', source: 'pieceRoute', text: 'You play Nbd2, sending the knight on to e3, by way of f1.', squares: ['f1', 'e3'], weight: 52 }),
    ]);
    expect(out.startsWith('You play Nbd2, sending the knight on to e3')).toBe(true);
  });

  it('one claim on the same squares is said in the words that say more (a kick over a bare attack)', () => {
    const attack = fact({ idea: 'threat', text: 'They play a6 — it attacks your bishop on b5.', squares: ['b5'], weight: 70 });
    const kick = fact({ idea: 'tempo', source: 'fundamental', text: 'They play a6 — it kicks your bishop off b5, gaining time.', squares: ['b5'], weight: 40 });
    expect(said([attack, kick])).toBe('They play a6 — it kicks your bishop off b5, gaining time.');
  });
  it('the same squares in other words are one claim ("guards e5" / "supports the center, guarding e5")', () => {
    const out = said([
      fact({ idea: 'guard', text: 'You play d6 — it adds a guard to your pawn on e5.', squares: ['e5'], weight: 64 }),
      fact({ idea: 'center', text: 'You play d6 — it supports the center, guarding e5.', alsoText: 'It also supports the center, guarding e5.', squares: ['e5'], weight: 60, source: 'fundamental' }),
    ]);
    expect(out.match(/e5/g)?.length).toBe(1);
  });

  it('a move whose facts only restate the board says nothing (the quiet-move rule)', () => {
    expect(said([fact({ idea: 'recapture', text: 'You play Nxe3 — it takes back the bishop.', restates: true })])).toBe('');
  });

  it('the second job is said as its own kind, in its step, for either seat', () => {
    const lead = fact({ idea: 'prevent', text: 'You play h3 — it keeps their bishop off g4.', squares: ['g4'], weight: 70 });
    const close = fact({ idea: 'king-safety', text: 'You play h3 — it makes luft.', alsoText: 'It also makes luft.', weight: 60 });
    const mine = composeThought([lead, close], 'chat', null, NOT_LED, null).kept;
    expect(mine.map((f) => [f.kind, f.step])).toEqual([['move-job', 'yours'], ['two-jobs', 'yours']]);
    const theirs = composeThought([lead, close].map((f) => ({ ...f, seat: 'opponent' as const, step: 'theirs' as const })), 'chat', null, NOT_LED, null).kept;
    expect(theirs.map((f) => [f.kind, f.step])).toEqual([['move-job', 'theirs'], ['two-jobs', 'theirs']]);
  });

  it('behind a material win, where the piece now stands is a by-product, never the second job', () => {
    const wins = fact({ idea: 'win-material', text: 'You play Qxa1+ — it wins a rook.', squares: ['a1'], weight: 95 });
    const centre = fact({ idea: 'center', text: 'You play Qxa1+ — it takes aim at the center.', alsoText: 'It also takes aim at the center.', squares: ['d4'], weight: 86 });
    const out = composeThought([wins, centre], 'lesson', null, NOT_LED, null);
    expect(out.spoken).toBe('You play Qxa1+ — it wins a rook.');
    expect(out.held.map((h) => h.why)).toContain('by-product');
  });

  it('what the move gave up is said behind it, but is not one of its jobs', () => {
    const space = fact({ idea: 'outpost', text: 'You play g5 — it takes the g5 outpost.', squares: ['g5'], weight: 80 });
    const kick = fact({ idea: 'tempo', text: 'You play g5 — it kicks their knight off f4.', alsoText: 'It also kicks their knight off f4.', squares: ['f4'], weight: 75 });
    const cover = fact({ kind: 'aspect-own-king-cover', idea: 'king-safety', text: "You play g5 — it loosens your own king's cover, and a pawn never moves back.", alsoText: "It also loosens your own king's cover, and a pawn never moves back.", weight: 70 });
    const out = composeThought([space, kick, cover], 'chat', null, NOT_LED, null);
    expect(out.kept.map((f) => f.kind)).toEqual(['move-job', 'two-jobs', 'aspect-own-king-cover']);
    expect(out.kept.filter((f) => f.kind === 'two-jobs')).toHaveLength(1);
  });

  it('behind another line on the move, every job of its own speaks as one more job', () => {
    const job = fact({ idea: 'prepare', text: 'You play Nbd2 — it prepares e4.', squares: ['e4'], weight: 60 });
    const next = fact({ idea: 'guard', text: 'You play Nbd2 — it guards c4.', alsoText: 'It also guards c4.', squares: ['c4'], weight: 55 });
    const out = composeThought([job, next], 'chat', null, new Set(['yours']), null);
    expect(out.kept.map((f) => f.kind)).toEqual(['two-jobs', 'two-jobs']);
  });

  it('a hold on a promise is undone: the job speaks when the fact that said more does not', () => {
    // 🔴 Danya bench, game 1 (2026-12-03). The pre-pass holds a fact because
    // another says its claim with more, over EVERY fact, before one is
    // picked — so when the fuller fact is then refused, already said or
    // proven green, neither speaks. On his notes 5, 6 and 28 the move's own
    // job went unsaid that way, and CLAUDE.md marks it required.
    // Worded without a piece claim, so the voice's board check is not the
    // thing under test (the real sentences name their pieces; here the FEN is
    // a fixture and a false "their queen on b7" would be refused outright).
    const job = fact({ idea: 'threat', text: 'You play Nd5 — it hits c7.', squares: ['c7'], claims: ['idea:threat:c7'], weight: 60 });
    // Says the same claim with more (`SAYS_MORE`: win-material over threat).
    const more = fact({ idea: 'win-material', text: 'You play Nd5 — it wins material on c7.', squares: ['c7'], claims: ['idea:win:c7'], weight: 90 });
    const memory = { keys: new Set<string>() };
    // First turn: the fuller fact speaks, the job is held — correctly.
    const first = composeThought([job, more], 'lesson', memory, NOT_LED, null);
    expect(first.spoken).toContain('wins material on c7');
    expect(first.spoken).not.toContain('it hits c7');
    // Second turn, same lesson: the fuller fact is already said, so nothing
    // says the claim unless the hold is undone. It must be the job.
    const second = composeThought([job, more], 'lesson', memory, NOT_LED, null);
    expect(second.spoken).toContain('hits c7');
    expect(second.held.filter((h) => h.fact.id === job.id)).toEqual([]);
  });

  it('a hold is NOT undone when the turn already says that claim in another step', () => {
    // 🔴 Decision baseline, sicilianClosed 1000 ply 56 (2026-12-03). The pass
    // above re-admits a fact whose dominator never spoke — but it checked
    // `picked` only WITHIN the fact's own step, and a re-admission is a
    // sentence added AFTER the picking, heard beside every sentence the turn
    // already has. So it spliced "It also attacks their pawn on c2." into a
    // turn that had already said "From there it hits their pawns on c2 and
    // h2": the same claim, a different step, and the square named a third
    // time (human voice rule 3). A late splice must clear a STRICTER bar than
    // a pick, not a looser one.
    const job = fact({ idea: 'threat', text: 'You play Re2 — it attacks c2.', squares: ['c2'], claims: ['idea:threat:c2'], weight: 60 });
    const more = fact({ idea: 'win-material', text: 'You play Re2 — it wins material on c2.', squares: ['c2'], claims: ['idea:win:c2'], weight: 90 });
    // The SAME claim, said in the BOARD step by another computer — the shape
    // the old guard could not see.
    const board = fact({ idea: 'threat', text: 'From there it hits their pawn on c2.', squares: ['c2'], claims: ['idea:board:c2'], weight: 70, step: 'board', kind: 'stock', group: 'structure', computer: 'pictureLedger', source: 'picture' });
    const memory = { keys: new Set<string>() };
    // Say the fuller fact on an earlier move, so that on the move under test
    // it is already said and the hold on `job` is a hold on a promise — the
    // ply-56 shape, where the board read and the splice land in ONE turn.
    composeThought([more], 'chat', memory, NOT_LED, null);
    const turn = composeThought([job, more, board], 'chat', memory, NOT_LED, null);
    // The board step says the claim, so the re-admission must not happen.
    expect(turn.spoken).toContain('hits their pawn on c2');
    expect(turn.spoken).not.toContain('it attacks c2');
    expect(turn.held.some((h) => h.fact.id === job.id)).toBe(true);
  });

  it('a hold on a promise IS still undone when nothing else says the claim', () => {
    // The negative control for the guard above: with no other fact carrying
    // the claim, the re-admission must still happen (the test before this one
    // is the rule it must not break).
    const job = fact({ idea: 'threat', text: 'You play Nd5 — it hits c7.', squares: ['c7'], claims: ['idea:threat:c7'], weight: 60 });
    const more = fact({ idea: 'win-material', text: 'You play Nd5 — it wins material on c7.', squares: ['c7'], claims: ['idea:win:c7'], weight: 90 });
    const elsewhere = fact({ idea: 'center', text: 'Your pawn holds the middle from d4.', squares: ['d4'], claims: ['idea:center:d4'], weight: 70, step: 'board', kind: 'stock', group: 'structure', computer: 'pictureLedger', source: 'picture' });
    const memory = { keys: new Set<string>() };
    composeThought([more], 'lesson', memory, NOT_LED, null);
    const turn = composeThought([job, more, elsewhere], 'lesson', memory, NOT_LED, null);
    expect(turn.spoken).toContain('hits c7');
    expect(turn.held.filter((h) => h.fact.id === job.id)).toEqual([]);
  });

  it('a lesson says an idea once across its moves', () => {
    const memory = { keys: new Set<string>() };
    const f = fact({ idea: 'center', text: 'You play d4 — it stakes a claim in the center.', claims: ['idea:center:d4'] });
    expect(composeThought([f], 'lesson', memory, NOT_LED, null).spoken).not.toBe('');
    expect(composeThought([{ ...f, text: 'You play d4 — it stakes a claim in the center, again.' }], 'lesson', memory, NOT_LED, null).spoken).toBe('');
  });
});

// THE STUDENT'S RECORD (David 2026-11-12: "Unless the student record shows it
// doesn't need to be said").
describe('the record decides what is held and what rises', () => {
  const rec = (states: Record<string, 'red' | 'green' | 'short'>): ThoughtRecord => ({ stateOf: (t) => states[t] ?? 'grey', levels: levelsOf(states) });
  const develop = fact({ idea: 'develop', text: 'You play Nf3 — it develops your knight.', squares: ['f3'] });
  it('a skill the record proves (green) is held', () => {
    const out = composeThought([develop], 'review', null, NOT_LED, rec({ 'neglected-development': 'green' }));
    expect(out.spoken).toBe('');
    expect(out.held[0]?.why).toBe('record-green');
  });
  it('grey (never asked) teaches in full', () => {
    expect(said([develop], rec({}))).not.toBe('');
  });
  it('a hidden consequence still speaks on a green skill, and so does a danger', () => {
    const setUp = fact({ source: 'deepFact', idea: 'set-up', text: 'You play Nf3 — then Ng5 hits f7 twice.', squares: ['f7'] });
    expect(said([setUp], rec({ 'missed-set-up': 'green' }))).not.toBe('');
    const danger = fact({ step: 'danger', idea: 'win-material', text: 'Your knight on c3 is hanging.', squares: ['c3'] });
    expect(said([danger], rec({ 'missed-your-free-piece': 'green' }))).not.toBe('');
  });
  it('a red skill rises within its band', () => {
    const a = fact({ idea: 'guard', text: 'You play Re1 — it guards e4.', alsoText: 'It also guards e4.', squares: ['e4'], weight: 90 });
    const b = fact({ idea: 'file', text: 'You play Re1 — it takes the open e-file.', alsoText: 'It also takes the open e-file.', squares: ['e1'], weight: 10 });
    expect(said([a, b], rec({})).startsWith('You play Re1 — it guards e4')).toBe(true);
    expect(said([a, b], rec({ 'passive-rook': 'red' })).startsWith('You play Re1 — it takes the open e-file')).toBe(true);
  });
});

// THE THREE TIERS, ALGO'D TO THE STUDENT (WO-TIERS-01, David 2026-11-17).
describe('facts, key concepts and advanced concepts weigh by the record', () => {
  const rec = (states: Record<string, 'red' | 'green'>): ThoughtRecord => ({ stateOf: (t) => states[t] ?? 'grey', levels: levelsOf(states) });
  const keyGreen = rec(Object.fromEntries((Object.keys(IDEA_TIER) as Array<keyof typeof IDEA_TIER>)
    .filter((k) => IDEA_TIER[k] === 'key').map((k) => IDEA_SKILL[k].student).filter(Boolean).map((t) => [t as string, 'green' as const])));
  // Two jobs of one move, equal in every other way: a key concept (the long
  // diagonal) and an advanced one (the weak square), neither a recorded skill.
  const key = fact({ idea: 'diagonal', text: 'You play Bg2 — it takes the long diagonal.', alsoText: 'It also takes the long diagonal.', squares: ['g2'], weight: 50 });
  const adv = fact({ idea: 'weakness', text: 'You play Bg2 — it eyes their weak d5 square.', alsoText: 'It also eyes their weak d5 square.', squares: ['d5'], weight: 50 });
  const lead = (r: ThoughtRecord | null): string => said([key, adv], r).split('.')[0];
  it('fundamentals held is read off the record, absent is not held', () => {
    expect(fundamentalsHeld(rec({}))).toBe(0);
    expect(fundamentalsHeld(keyGreen)).toBe(1);
  });
  it('while the fundamentals are not held the key concept rises; once held, the advanced one does', () => {
    const notHeld = lead(rec({}));
    const held = lead(keyGreen);
    expect(notHeld).not.toBe(held);
    expect(held).toMatch(/weak d5/);
  });
  it('a weighting, never a gate: both are said either way (a chat says every job)', () => {
    for (const r of [rec({}), keyGreen, null]) {
      const out = saidChat([key, adv], r);
      expect(out).toMatch(/long diagonal/);
      expect(out).toMatch(/weak d5/);
    }
  });
});

describe('the fitted order', () => {
  it('every prior names an idea or a computer the composer knows', () => {
    for (const k of Object.keys(policy.ideaPrior)) expect(Object.keys(IDEA_FAMILY)).toContain(k);
    for (const k of Object.keys(policy.sourcePrior)) expect(Object.keys(SOURCE_DEPTH)).toContain(k);
  });
  it('no hidden idea or computer is fitted below zero (David: weighted heavily)', () => {
    for (const [k, v] of Object.entries(policy.ideaPrior)) if (IDEA_DEPTH[k as keyof typeof IDEA_DEPTH] === 'hidden') expect(v).toBeGreaterThanOrEqual(0);
    for (const [k, v] of Object.entries(policy.sourcePrior)) if (SOURCE_DEPTH[k as keyof typeof SOURCE_DEPTH] === 'hidden') expect(v).toBeGreaterThanOrEqual(0);
  });
  it('the offline replay holds the same depth tables as the code', () => {
    const py = readFileSync('scripts/bench/thought_replay.py', 'utf8');
    const set = (name: string): string[] => (py.match(new RegExp(`^${name} = \\{([^}]*)\\}`, 'm'))?.[1] ?? '').split(',').map((x) => x.trim().replace(/'/g, '')).filter(Boolean).sort();
    expect(set('HIDDEN_SOURCES')).toEqual(Object.entries(SOURCE_DEPTH).filter(([, d]) => d === 'hidden').map(([k]) => k).sort());
    expect(set('HIDDEN_IDEAS')).toEqual(Object.entries(IDEA_DEPTH).filter(([, d]) => d === 'hidden').map(([k]) => k).sort());
    expect(set('OBVIOUS_IDEAS')).toEqual(Object.entries(IDEA_DEPTH).filter(([, d]) => d === 'obvious').map(([k]) => k).sort());
  });
});


// ONLY WHAT GETS US TO HIS VOICE SPEAKS (David 2026-12-04), from the one
// table every door reads (`hisVoice.ts`); a lesson says one reason a move,
// Review — the deep dive — every job.
describe('his voice', () => {
  const job = fact({ idea: 'prevent', text: 'You play h3 — it keeps their bishop off g4.', squares: ['g4'], weight: 70 });
  const plain = fact({ idea: 'king-safety', text: 'You play h3 — it makes luft.', alsoText: 'It also makes luft.', weight: 60 });
  const hidden = fact({ source: 'deepFact', idea: 'set-up', text: 'You play h3 — then Bxh3 drops a bishop.', alsoText: 'Then Bxh3 drops a bishop.', squares: ['h3'], weight: 50 });
  const choice = fact({ step: 'choices', source: 'weighed', idea: 'choice', text: 'Why h3? On a3 it would leave the bishop free to pin.', squares: ['a3'], weight: 50 });
  const eye = fact({ step: 'theirs', seat: 'opponent', source: 'boardDepth', computer: 'buildOpponentIntent', idea: 'threat', text: "Keep an eye on the opponent's Nd4 — that's their strongest try here.", squares: ['d4'], weight: 60 });
  const menu = fact({ step: 'board', source: 'boardDepth', computer: 'boardPlanFacts', idea: 'plan', text: 'The plan from here: bring your bishops out.', weight: 60 });
  it('a lesson says one reason a move: a plain second job waits, a hidden consequence is added', () => {
    const out = composeThought([job, plain, hidden], 'lesson', null, NOT_LED, null);
    expect(out.spoken).toContain('keeps their bishop off g4');
    expect(out.spoken).toContain('drops a bishop');
    expect(out.spoken).not.toContain('luft');
    expect(out.held.find((h) => h.fact.id === plain.id)?.why).toBe('not-his-idea');
  });
  it('Review is the deep dive: every job speaks', () => {
    expect(composeThought([job, plain, hidden], 'review', null, NOT_LED, null).spoken).toContain('luft');
  });
  for (const surface of ['lesson', 'review'] as const) {
    it(`${surface}: the choice speaks; the bare engine move and the plan menu are held, never deleted`, () => {
      const out = composeThought([job, choice, eye, menu], surface, null, NOT_LED, null);
      expect(out.spoken).toContain('Why h3?');
      expect(out.spoken).not.toContain('Keep an eye');
      expect(out.spoken).not.toContain('plan from here');
      expect(out.held.filter((h) => h.why === 'not-his-idea').map((h) => h.fact.id).sort()).toEqual([eye.id, menu.id].sort());
    });
  }
  it('a chat answers what was asked: every job and every read', () => {
    const out = composeThought([job, plain, eye], 'chat', null, NOT_LED, null);
    expect(out.spoken).toContain('luft');
    expect(out.spoken).toContain('Keep an eye');
  });
});
