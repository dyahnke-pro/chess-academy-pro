// LEARN SPEAKS IN HIS SHAPE ONLY (David 2026-12-06: "we also need to remove
// the narrations that dont sound like him. so pretty much everything we said
// needs to be replaced with his questions, their idea, how to stop it").
//
// Read beside his own Scandinavian speedrun (26ZXZEiudhA, 0:33–2:50): he names
// the line in a breath and the plan ("nothing crazy, develop and control the
// center"); then "be careful" — what is THEIR next move, what do they want
// (…Bg4 on the knight guarding d4); then the move that stops it (h3); then
// "now that we've dealt with his main idea, develop" — and again: they want
// …Rd8 and …b5 with tempo, so a4. He never describes his own move ("your move
// stakes out the center", "your move trades pawns" — what our Learn said on
// 2026-12-06, every move).
//
// So in Learn's live turn only these lanes speak: the opening's name and what
// it is; THEIR idea, threat or plan, the time their move lost, and how to meet
// it; danger; a real mistake with its why and its habit; a tactic, theirs or
// yours; the phase change. Every other lane is HELD, never deleted: its
// computer still runs, still feeds the record, and Review (the deep dive) and
// chat still say it.
//
// A Record over every lane, so a new lane does not compile until someone
// decides whether it is his shape.

import type { LearnLane } from './learnTurnDoor';
import type { FactGroup } from './coachFact';

/** `true`: the lane speaks in Learn. A string: why it is held there. */
const LEARN_DANYA_SHAPE: Record<LearnLane, true | string> = {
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

export function speaksInLearn(lane: LearnLane): boolean {
  return LEARN_DANYA_SHAPE[lane] === true;
}

/** THE SHARED LESSON SET SPEAKS BY ITS IDEA, NOT AS A LANE (the Danya bench on
 *  his French game, 2026-12-06: holding the whole `thought` lane threw away his
 *  structure, breaks, weaknesses and alternatives — built 100%, said 0–33%).
 *  His kinds speak; a description of the student's own move, its grade and the
 *  bait it set are held. A `Record`, so a new group is decided here. */
const THOUGHT_GROUP_SPEAKS: Record<FactGroup, true | string> = {
  danger: true, name: true, theirSide: true, choices: true, notYet: true, line: true,
  story: true, structure: true, tactics: true, setup: true, technique: true, concepts: true,
  move: 'speaks only about their move — a description of the student\'s own move is not his voice',
  grade: 'the grade speaks through the mistake lane, with its why',
  verdict: 'a standing verdict, not his voice in play',
  habit: 'the habit speaks through the mistake lesson, after the loss',
  bait: 'a description of the student\'s own move',
};

/** COMPUTERS OF THE SHARED SET THAT ARE A STANDING READ, NOT HIS IDEA (game 1
 *  walk, 2026-12-06): the ledger — "You can get at two of their weak spots.
 *  The worst is…", "On your side of the ledger: the rook on a1…" — said on
 *  moves 8, 9, 13, 15 and 19. He names ONE target when it matters (the
 *  target computer still speaks: "the target is now the pawn on c4"); he never
 *  reads the inventory aloud mid-game. Review and chat still say it. */
const STANDING_READS: ReadonlySet<string> = new Set(['pictureLedger']);

/** Does this fact speak in Learn? A lane in his shape speaks; the shared
 *  lesson set speaks by its idea's group, and its `move` group only about
 *  their move. */
export function factSpeaksInLearn(f: { lane: LearnLane; group: FactGroup; seat: string; computer?: string }): boolean {
  if (f.lane !== 'thought') return speaksInLearn(f.lane);
  if (f.computer && STANDING_READS.has(f.computer)) return false;
  if (f.group === 'move') return f.seat === 'opponent';
  return THOUGHT_GROUP_SPEAKS[f.group] === true;
}
