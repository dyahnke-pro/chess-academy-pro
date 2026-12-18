// THE PERSONA'S SLOTS (fix A, docs/danya-build/PLAN-WHY-DECIDER.md;
// COACH-PERSONA.md §3–§4). A turn is not a pile of facts competing alone: it
// has a SHAPE, and each part of the shape is a slot. A slot holds one fact (the
// best by its stakes, ranked inside the slot only — fix B) or a NAMED reason it
// is empty. What fits no slot is held `not-in-slot` (still computed, still
// recorded). The renderer says the filled slots, in order, one to one.
//
//   correction — their move · what your move allowed (cause + line) · the
//                better move's job (held for the Hint) · the habit (by kind)
//   decision   — process praise · the move's why · their move (SPOKEN_ORDER;
//                COACH-PERSONA §3 names both, no order between them)
//   quiet      — the turning point (phase, their plan, only-move) · their move
//
// PURE. No Dexie, no engine.
import type { LearnLane } from './learnTurnDoor';
import type { FactGroup } from './coachFact';

export type SlotEmpty =
  | 'no-candidate'     // no computer produced a fact for it on this board
  | 'no-prior-move'    // the game has no move of theirs before this one
  | 'held-for-hint'    // computed, said only when the student taps Hint
  | 'faded'            // the record proves the skill (green): quiet by rule
  | 'names-answer'     // every candidate would hand over the answer
  | 'no-why'           // every candidate states a job with no reason
  | 'said-with-cause'; // its fact was already said in another slot (the why unit's contrast)

export interface SlotFill {
  text: string | null;
  /** Why the slot is empty (null exactly when it holds text). */
  empty: SlotEmpty | null;
  /** The computer whose fact fills it. */
  computer: string | null;
}

export const filled = (text: string, computer: string): SlotFill => ({ text, empty: null, computer });
export const emptySlot = (why: SlotEmpty): SlotFill => ({ text: null, empty: why, computer: null });

export interface CorrectionSlots {
  theirMove: SlotFill;
  allowed: SlotFill;
  /** Held for the Hint: never part of the spoken correction. */
  betterJob: SlotFill;
  habit: SlotFill;
}
export interface DecisionSlots { why: SlotFill; praise: SlotFill; theirMove: SlotFill }
export interface QuietSlots { turningPoint: SlotFill; theirMove: SlotFill }

export type TurnSlots =
  | { kind: 'correction'; slots: CorrectionSlots }
  | { kind: 'decision'; slots: DecisionSlots }
  | { kind: 'quiet'; slots: QuietSlots };

/** The order each turn kind says its slots in. The correction's better job is
 *  not in it: it waits for the Hint. */
export const SPOKEN_ORDER: { correction: ReadonlyArray<keyof CorrectionSlots>; decision: ReadonlyArray<keyof DecisionSlots>; quiet: ReadonlyArray<keyof QuietSlots> } = {
  correction: ['theirMove', 'allowed', 'habit'],
  decision: ['praise', 'why', 'theirMove'],
  quiet: ['turningPoint', 'theirMove'],
};

/** What the turn says: its filled spoken slots, in order, joined — and
 *  nothing else. */
export function spokenText(t: TurnSlots): string {
  const order = SPOKEN_ORDER[t.kind] as ReadonlyArray<string>;
  const slots = t.slots as unknown as Record<string, SlotFill>;
  return order.map((k) => slots[k]?.text).filter((x): x is string => !!x).join(' ');
}

/** The slot row for the turn's record (fix K): each slot filled or why empty. */
export function slotRow(t: TurnSlots): Record<string, string> {
  const out: Record<string, string> = { kind: t.kind };
  for (const [k, v] of Object.entries(t.slots as unknown as Record<string, SlotFill>)) out[k] = v.text ? `filled:${v.computer ?? '?'}` : `empty:${v.empty}`;
  return out;
}

/** FIX B — stakes rank INSIDE a slot only: the best candidate for one slot. */
export function bestInSlot<T extends { stakes: number }>(candidates: readonly T[]): T | null {
  return candidates.reduce<T | null>((b, c) => (!b || c.stakes > b.stakes ? c : b), null);
}

/** A JOB WITH NO WHY: the better move's reason only names where a piece
 *  goes ("it would head on to b2") — a destination, not what it is for. */
export function bareDestination(text: string): boolean {
  return /^(?:there was a better move here: )?(?:it would |would )?(?:head|go|come|step|move|drop|retreat)(?:s)? (?:on |back )?(?:to )?[a-h][1-8]\.?$/i.test(text.trim());
}

// ── THE LEARN SLOT RULES (fix C step 3): WHICH LANES MAY FILL A SLOT ────────
// Stated once, here, from the persona (COACH-PERSONA.md §3–§4; COACH-VOICE.md
// §9), replacing the shape table built from Danya's videos (learnDanyaShape,
// deleted). A Learn turn is its slots; a lane fills one only when what it says
// is one of the slot's kinds:
//   - the frame and the turning point: the opening's name and what it is, the
//     phase and what the game is now about;
//   - their move: their idea, threat or plan, the time their move lost, how to
//     meet it;
//   - what your move allowed / the danger: a real mistake with its why, a
//     tactic (theirs or yours), the danger on the board now;
//   - the habit: the habit that finds it next time.
// Never a slot, in Learn: a description of the move just played (it is not a
// why — the why unit is), master-game statistics and theory (the Theory button
// and Review say them), a standing board read, the record recited. Each such
// lane is HELD (`not-in-slot`), never deleted: its computer still runs, still
// feeds the record, and Review and chat still say it. A `Record`, so a new lane
// fails to compile until its rule is stated here.
export const LEARN_LANE_RULE: Readonly<Record<LearnLane, true | string>> = {
  // ── the name and what the opening is ──
  opening: true,
  openingIdentity: true,
  openingEquivalence: 'theory aside — Review and chat say it',
  // ── their idea, and how to meet it ──
  prophylaxis: true,
  chainLever: true,
  openCentre: true,
  kingDefender: true,
  closedCentreKick: true,
  theirPurpose: true,
  theirIntent: true,
  theirMoveCost: true,
  gap: true,
  tempo: true,
  planArc: true,
  ifTheyPlay: true,
  threatAnswer: true,
  temptingRefuted: true,
  rejectedTempting: true,
  patternFails: true,
  heldMove: true,
  compensation: true,
  // ── danger ──
  threat: true,
  dangerLevels: true,
  kingSafety: true,
  stalemate: true,
  kingSquares: true,
  kingWalk: true,
  // ── a real mistake, its why and its habit ──
  mistake: true,
  drawback: true,
  fundamental: true,
  coachMistake: true,
  knownSlip: true,
  blunderCheck: true,
  mistakeHabit: true,
  autopilot: true,
  kneeJerk: true,
  countMethod: true,
  checkMethod: true,
  keepPressing: true,
  // ── tactics, either side ──
  tactic: true,
  playedConcept: true,
  foundMove: true,
  slipAnswer: true,
  // ── the game changing ──
  phase: true,
  pawnEnding: true,
  pushOrHold: true,
  // ── held: descriptions of the move just played, statistics, standing reads ──
  commentary: 'a standing board read',
  behavior: 'a standing observation',
  openingIdea: 'master-game statistics',
  openingRoads: 'master-game statistics',
  openingChoice: 'master-game statistics',
  openingCost: 'a description of the move just played',
  openingTheirs: 'master-game statistics',
  openingStory: 'a standing read of the opening',
  positional: 'a standing board read',
  structure: 'a standing board read',
  pieceQuality: 'a standing board read',
  register: 'a deliberation aside',
  positionFacts: 'a standing board read',
  priorityFirst: 'a generic priority',
  bookMove: 'theory aside — Review says it',
  openingTheory: 'theory aside — the Theory button says it',
  moveGains: 'a description of the move just played',
  movePoint: 'a description of the move just played',
  moveIntent: 'a description of the move just played',
  moveOrder: 'a description of the move just played',
  recapture: 'a description of the move just played',
  kingAttack: 'a description of the move just played',
  ruleException: 'a description of the move just played',
  falseAlarm: 'a description of the move just played',
  causalChain: 'a history of the game',
  character: 'a standing read of the position',
  fileRace: 'a description of the move just played',
  timing: 'a description of the move just played',
  trade: 'a description of the move just played',
  strongChoice: 'master-game statistics',
  tradeLedger: 'a description of the move just played',
  notYetPlayed: 'a description of the move just played',
  holdResource: 'a description of the move just played',
  captureChoice: 'a description of the move just played',
  kickMap: 'a description of the move just played',
  breakRace: 'a description of the move just played',
  structureJudgement: 'a standing board read',
  lastTimeHere: 'the record, never recited',
  sameAsLastTime: 'the record, never recited',
  keptHome: 'a description of the move just played',
  kingRule: 'a rule of thumb aside',
  baitSet: 'a description of the move just played',
  alsoGood: 'a description of the move just played',
  squareChoice: 'a description of the move just played',
  pawnBreak: 'a description of the move just played',
  oppositeBishops: 'a standing board read',
  planSteps: 'a generic plan line',
  thought: 'the shared lesson set: speaks by the group of its idea (`THOUGHT_GROUP_SPEAKS`), never wholesale',
};


/** The shared lesson set (lane `thought`) fills a slot by its idea's group. */
export const THOUGHT_GROUP_RULE: Readonly<Record<FactGroup, true | string>> = {
  danger: true, name: true, theirSide: true, choices: true, notYet: true, line: true,
  story: true, structure: true, tactics: true, setup: true, technique: true, concepts: true,
  move: 'speaks only about their move — a description of the student\'s own move is not a why',
  grade: 'the grade speaks through the mistake lane, with its why',
  verdict: 'a standing verdict, not a slot of the turn',
  habit: 'the habit speaks through the mistake lesson, after the loss',
  bait: 'a description of the student\'s own move',
};

/** A standing read of the shared set (the ledger: "On your side of the
 *  ledger…"), not a slot's kind; the target computer still fills one. */
const STANDING_READS: ReadonlySet<string> = new Set(['pictureLedger']);

/** May this fact fill a Learn slot at all? A lane by its rule; the shared
 *  lesson set by its idea's group, and its `move` group only about their move. */
export function laneMaySpeak(f: { lane: LearnLane; group: FactGroup; seat: string; computer?: string }): boolean {
  if (f.lane !== 'thought') return LEARN_LANE_RULE[f.lane] === true;
  if (f.computer && STANDING_READS.has(f.computer)) return false;
  if (f.group === 'move') return f.seat === 'opponent';
  return THOUGHT_GROUP_RULE[f.group] === true;
}
