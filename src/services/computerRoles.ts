// EVERY COMPUTER IS DUAL-USE — THE TABLE THAT MAKES IT CHECKABLE (David
// 2026-09-30: "Make sure all other computers carry the same dual role"; the
// foundation's rule: "A computer only serves the loop if it is wired BOTH
// WAYS").
//
// Each Learn lane is one computer's voice, so the table is keyed by lane: a new
// lane FAILS TO COMPILE until someone answers, for it, what it teaches, what it
// records about the student, and which question on Play reaches it. Every
// answer is one of three honest states:
//   'wired' — the code path exists (named in `via`, and the gate checks it);
//   'owed'  — it should exist and does not yet (a shrink-only count);
//   'na'    — it genuinely cannot, with the reason written down (a
//             description of the opponent's move has no skill of the
//             student's to record; a line said BEFORE the move is prompted).
//
// RECORDS means a write to the student model: a `broken` row through the live
// slip capture (`useDiscussionPractice.evaluatePlayerMove` →
// `captureMisconception`, tagged by the attributor) or a `held` row through
// `recordTeachingEvidence` / `recordMoveEvidence`.
import type { LearnLane } from './learnTurnDoor';
import type { MisconceptionTagId } from '../data/misconceptionTags';

type RoleState =
  | { state: 'wired'; via: string }
  | { state: 'owed'; what: string }
  | { state: 'na'; why: string };

interface ComputerRole {
  /** The computer behind the lane (module name). */
  computer: string;
  /** The student-model tag this lane's question is about, or null. */
  tag: MisconceptionTagId | null;
  /** HELD — the student answered it. */
  held: RoleState;
  /** BROKEN — the student missed it. */
  broken: RoleState;
  /** Reachable on demand from a typed question on Play. */
  askable: RoleState;
}

const OPP = (what: string): RoleState => ({ state: 'na', why: `about the opponent's move (${what}) — no answer of the student's to record` });
const PRE = { state: 'na', why: 'said BEFORE the move — the answer after it is prompted, and prompted rows count as neither held nor broken (an UNANNOUNCED find is still recorded by recordMoveEvidence)' } as const;
const DESC = (what: string): RoleState => ({ state: 'na', why: `a description of the board (${what}) — no question posed to the student` });
const SLIP: RoleState = { state: 'wired', via: 'captureMisconception' };

/** Said BEFORE the student moves (a warning, an announcement): the skill it
 *  teaches can be green from evidence recorded elsewhere, so it fades on it. */
export function saidBeforeTheMove(role: ComputerRole | undefined): boolean {
  return role?.held === PRE;
}

export const COMPUTER_ROLES: Record<LearnLane, ComputerRole> = {
  // ── the king walked by hand (`kingWalk`, 2026-11-04) ──
  kingSquares: { computer: 'kingWalk.kingSquares', tag: 'missed-opponents-threat', held: { state: 'wired', via: 'recordMoveEvidence (capabilitiesPosed)' }, broken: SLIP, askable: { state: 'na', why: 'said about the king move just played — the check itself asked the question' } },
  kingWalk: { computer: 'kingWalk.castleByHandMove', tag: 'king-stuck-center', held: { state: 'wired', via: 'recordMoveEvidence (capabilitiesPosed)' }, broken: SLIP, askable: { state: 'wired', via: 'isPositionAssessmentQuestion' } },
  keptHome: { computer: 'kingWalk.keptHome', tag: null, held: { state: 'na', why: 'a bishop kept home on purpose is a choice the student made, not a question the board posed' }, broken: { state: 'na', why: 'developing that bishop instead is no miss the board can prove' }, askable: { state: 'na', why: 'said about the king move just played' } },
  kingRule: { computer: 'kingWalk.kingFromCentre', tag: null, held: DESC('a rule of thumb on the king walk just played'), broken: DESC('a rule of thumb'), askable: { state: 'na', why: 'a rule of thumb said after the king walked' } },
  // ── the reply tree (`ifTheyPlay`, his "if they X, you play Y") ──
  ifTheyPlay: { computer: 'ifTheyPlay', tag: null, held: { state: 'na', why: 'the branches said are replies the game did not take — no answer of the student\'s was posed' }, broken: { state: 'na', why: 'the reply that came is answered by the student\'s own next move, graded and recorded as that move' }, askable: { state: 'na', why: 'said beside the move it follows; one reply asked about is answered by chat\'s own line read' } },
  // ── the bait (`baitSet`, WO-COACH-NEXT-TO-YOU-01 C4: induce mistakes) ──
  baitSet: { computer: 'baitBranch', tag: null, held: { state: 'na', why: 'a trap the student\'s move set: nothing of theirs was posed — no record row for inducing mistakes yet (grey, taught in full)' }, broken: { state: 'na', why: 'the reply that falls for it is a chance on the board, answered and recorded by the focus as the student\'s next move' }, askable: { state: 'na', why: 'said beside the move that set it' } },
  // ── the moves a player weighs (`weighedMoves`, 2026-11-05) ──
  temptingRefuted: { computer: 'weighedMoves.temptingRefuted', tag: null, held: { state: 'na', why: 'a move NOT played: the board posed nothing the student answered by passing it over that the move played does not already record' }, broken: { state: 'na', why: 'the move played is graded by its own cost; a candidate left unplayed is no miss' }, askable: { state: 'na', why: 'said about the move just played' } },
  alsoGood: { computer: 'weighedMoves.alsoGood', tag: null, held: DESC('two moves of one worth — no answer of the student\'s to record'), broken: DESC('two moves of one worth'), askable: { state: 'na', why: 'said about the move just played' } },
  squareChoice: { computer: 'weighedMoves.squareChoice', tag: null, held: { state: 'na', why: 'a square explained after the move — the square chosen is graded by the move\'s own cost' }, broken: { state: 'na', why: 'a worse square is a cost the move\'s own grade records' }, askable: { state: 'na', why: 'said about the move just played' } },
  // ── the teaching moves' new computers (2026-11-05) ──
  pawnBreak: { computer: 'pawnBreak', tag: null, held: { state: 'na', why: 'a break named after it is played — the move\'s own grade records it, and its timing is breakRace\'s question' }, broken: { state: 'na', why: 'a break played at a cost is graded by that cost; a break not played poses nothing the board can prove was missed' }, askable: { state: 'na', why: 'said about the move just played' } },
  chainLever: { computer: 'chainLever', tag: null, held: { state: 'na', why: 'advice before the move; the lever played is pawnBreak\'s, graded by its cost' }, broken: { state: 'na', why: 'a lever not played poses nothing the board can prove was missed' }, askable: { state: 'na', why: 'volunteered in Learn only' } },
  openCentre: { computer: 'openCentre', tag: null, held: { state: 'na', why: 'advice before the move; the capture played is graded by its cost' }, broken: { state: 'na', why: 'a capture not played poses nothing the board can prove was missed' }, askable: { state: 'na', why: 'volunteered in Learn only' } },
  closedCentreKick: { computer: 'closedCentreKick', tag: null, held: { state: 'na', why: 'advice before the move; the retreat played is graded by its cost' }, broken: { state: 'na', why: 'a retreat not played poses nothing the board can prove was missed' }, askable: { state: 'na', why: 'volunteered in Learn only' } },
  kingDefender: { computer: 'kingDefender', tag: null, held: { state: 'na', why: 'advice before the move; the check played is graded by its cost' }, broken: { state: 'na', why: 'a check not played poses nothing the board can prove was missed' }, askable: { state: 'na', why: 'volunteered in Learn only' } },
  oppositeBishops: { computer: 'oppositeBishops', tag: null, held: DESC('opposite-coloured bishops on the board — a reading said once, no question posed'), broken: DESC('opposite-coloured bishops'), askable: { state: 'na', why: 'said on the move that settles the shape' } },
  planSteps: { computer: 'planSteps', tag: null, held: DESC('the plan\'s next steps — a reading of the engine\'s line, no question posed'), broken: DESC('the plan\'s next steps'), askable: { state: 'na', why: 'said after the move, off the engine\'s line' } },
  compensation: { computer: 'compensation', tag: null, held: DESC('compensation for material — a reading of the position, no question posed'), broken: DESC('compensation for material'), askable: { state: 'na', why: 'a standing of the position, said once' } },
  thought: { computer: 'moveThoughtFacts (the shared fact set)', tag: null, held: { state: 'wired', via: 'recordMoveEvidence (capabilitiesPosed)' }, broken: SLIP, askable: { state: 'wired', via: 'isPositionAssessmentQuestion' } },
  // ── batch 1 (opening equivalence, order and timing) — `orderTeaching` ──
  openingEquivalence: { computer: 'openingEquivalence', tag: null, held: { state: 'na', why: 'a name for the board — the opening it is with moves thrown in — no answer of the student\'s to record' }, broken: { state: 'na', why: 'naming the reference opening poses no question the student can miss' }, askable: { state: 'wired', via: 'orderReads (depthClauses)' } },
  tradeLedger: { computer: 'tempoCount.tradeLedger', tag: 'tempo-handed', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'orderReads (captureTooEarly)' } },
  notYetPlayed: { computer: 'notYetPlayed', tag: 'neglected-development', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'orderReads (notYetIdea)' } },
  holdResource: { computer: 'holdResource', tag: 'bad-trade', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'orderReads (holdIdea)' } },
  captureChoice: { computer: 'captureChoice', tag: 'created-pawn-weakness', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'orderReads (captureChoiceIdea)' } },
  kickMap: { computer: 'kickMap', tag: 'tempo-handed', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'orderReads (kickLineRead)' } },
  breakRace: { computer: 'planRace.pawnSquareRace', tag: 'mistimed-pawn-break', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'orderReads (pawnSquareRaceRead)' } },
  patternFails: { computer: 'patternFails', tag: 'calculation-depth', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'orderReads (patternFails)' } },
  lastTimeHere: { computer: 'lastTimeHere', tag: null, held: { state: 'na', why: 'a recall of the student\'s own game, said after the move — the book departure itself is recorded by bookDepartureWeakness' }, broken: { state: 'na', why: 'the repeat is recorded by the sweep as a book departure; the recall poses no question of its own' }, askable: { state: 'na', why: 'a recall of their own record at this board, not a question about it' } },
  sameAsLastTime: { computer: 'lastTimeHere', tag: null, held: { state: 'na', why: 'a recall of the student\'s own game — only ever said on a repeat' }, broken: { state: 'na', why: 'the repeat is recorded by the sweep as a book departure; the recall poses no question of its own' }, askable: { state: 'na', why: 'a recall of their own record at this board, not a question about it' } },
  tactic: { computer: 'tacticsDetector', tag: 'missed-tactic', held: PRE, broken: SLIP, askable: { state: 'wired', via: 'isTacticsQuestion' } },
  threat: { computer: 'groundedAnswer.detectNewThreat', tag: 'missed-opponents-threat', held: PRE, broken: SLIP, askable: { state: 'wired', via: 'isOpponentMoveQuestion' } },
  playedConcept: { computer: 'playedConcept', tag: 'missed-tactic', held: { state: 'wired', via: 'recordConceptPlayed' }, broken: SLIP, askable: { state: 'na', why: 'names a concept a move already played — no question about the board' } },
  dangerLevels: { computer: 'counterThreat', tag: 'missed-opponents-threat', held: PRE, broken: SLIP, askable: { state: 'wired', via: 'isOpponentMoveQuestion' } },
  threatAnswer: { computer: 'threatAnswer', tag: 'missed-opponents-threat', held: PRE, broken: SLIP, askable: { state: 'wired', via: 'isOpponentMoveQuestion' } },
  falseAlarm: { computer: 'falseAlarm', tag: 'missed-opponents-threat', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'theirMoveAnswerLines' } },
  mistake: { computer: 'backwardLook / inaccuracyCall', tag: null, held: { state: 'na', why: 'only speaks on a slip' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  fundamental: { computer: 'learnFundamentalNarration', tag: null, held: { state: 'wired', via: 'recordMoveEvidence (capabilitiesPosed)' }, broken: SLIP, askable: { state: 'wired', via: 'isFundamentalsQuestion' } },
  drawback: { computer: 'backwardLook.lookConcession', tag: null, held: { state: 'na', why: 'only speaks on a cost' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  mistakeHabit: { computer: 'principleVoice.fundamentalHow / slipQuestion', tag: null, held: { state: 'na', why: 'the habit after a mistake — the mistake\'s own lane records it' }, broken: { state: 'na', why: 'the mistake\'s own lane records the miss' }, askable: { state: 'wired', via: 'isFundamentalsQuestion' } },
  blunderCheck: { computer: 'safetyHabits.blunderCheck', tag: 'hung-material', held: { state: 'na', why: 'only speaks when a piece was left and taken' }, broken: SLIP, askable: { state: 'wired', via: 'studentMoveAnswerLines' } },
  autopilot: { computer: 'safetyHabits.autopilotGuard', tag: null, held: { state: 'na', why: 'only speaks when the popular move cost' }, broken: SLIP, askable: { state: 'na', why: 'needs the amateur cache at the question\'s board, which Play\'s answer path does not warm' } },
  strongChoice: { computer: 'strongChoice (danya-play-db, depersonalized)', tag: null, held: { state: 'na', why: 'a data comparison, not a question the board posed' }, broken: { state: 'na', why: 'a different move is not a miss by itself — the grade judges it' }, askable: { state: 'wired', via: 'studentMoveAnswerLines' } },
  kneeJerk: { computer: 'kneeJerk', tag: 'calculation-depth', held: { state: 'na', why: 'only speaks when the reflex cost' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  pawnEnding: { computer: 'endgamePawnReads.pawnEndingTrade + outsidePasserDecoy', tag: null, held: { state: 'na', why: 'a method beat on the trade and a plan on the board; the grade records the slip' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  keepPressing: { computer: 'safetyHabits.keepPressing', tag: null, held: { state: 'na', why: 'only speaks when the slow move cost while winning' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  foundMove: { computer: 'criticalMoment.criticalMomentFound', tag: 'calculation-depth', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  heldMove: { computer: 'deliberation.deliberationVerdict (held at a deciding moment)', tag: 'calculation-depth', held: { state: 'na', why: 'the reveal AFTER the move; the key-moment line before it posed the question, so the answer is already filed as prompted' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  slipAnswer: { computer: 'playCommentary.slipAnswerText (studentMovePoint of the engine answer to their slip)', tag: 'calculation-depth', held: { state: 'na', why: 'the reveal AFTER the move; the coach already said there was something to find, so the answer is prompted' }, broken: SLIP, askable: { state: 'na', why: 'a reveal of a move the student just answered, not a question about the board' } },
  trade: { computer: 'tradeJudgement', tag: 'bad-trade', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  timing: { computer: 'moveTiming', tag: 'mistimed-pawn-break', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  recapture: { computer: 'recaptureChoice', tag: 'capture-toward-centre', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  moveOrder: { computer: 'moveOrder', tag: 'calculation-depth', held: { state: 'wired', via: 'recordHeld' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  // The decisive reason rides this lane (its tag comes from `reasonPosed`): held
  // live through recordHeld, missed through the game sweep's posed reason.
  moveIntent: { computer: 'moveIntent + decisiveReason', tag: 'no-plan', held: { state: 'wired', via: 'recordHeld' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  kingAttack: { computer: 'kingAttack', tag: null, held: { state: 'na', why: 'describes what a sound move adds; no failure tag it answers' }, broken: { state: 'na', why: 'silent on a costly move' }, askable: { state: 'wired', via: 'isAttackAssessmentQuestion' } },
  ruleException: { computer: 'ruleException', tag: null, held: { state: 'na', why: 'a rule broken correctly is not a skill with its own tag' }, broken: { state: 'na', why: 'speaks only when the exception is right' }, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  movePoint: { computer: 'studentMovePoint', tag: null, held: { state: 'wired', via: 'recordMoveEvidence (capabilitiesPosed)' }, broken: { state: 'na', why: 'speaks on a clean move only' }, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  stalemate: { computer: 'stalemateWatch', tag: 'botched-conversion', held: { state: 'wired', via: 'capabilitiesPosed' }, broken: SLIP, askable: { state: 'wired', via: 'dangerAnswerLines' } },
  countMethod: { computer: 'countMethod', tag: 'calculation-depth', held: { state: 'na', why: 'only speaks after a move that lost the count' }, broken: SLIP, askable: { state: 'wired', via: 'dangerAnswerLines' } },
  checkMethod: { computer: 'checkMethod', tag: null, held: PRE, broken: PRE, askable: { state: 'wired', via: 'dangerAnswerLines' } },
  prophylaxis: { computer: 'prophylaxis.findProphylaxis', tag: null, held: PRE, broken: PRE, askable: { state: 'wired', via: 'isBestMoveQuestion' } },
  priorityFirst: { computer: 'priorityFirst', tag: null, held: PRE, broken: PRE, askable: { state: 'wired', via: 'isBestMoveQuestion' } },
  rejectedTempting: { computer: 'playCommentary.buildRejectedTempting', tag: null, held: PRE, broken: PRE, askable: { state: 'wired', via: 'isCandidateMoveQuestion' } },
  register: { computer: 'deliberation', tag: null, held: PRE, broken: PRE, askable: { state: 'wired', via: 'isBestMoveQuestion' } },
  gap: { computer: 'gap nudge', tag: null, held: PRE, broken: PRE, askable: { state: 'wired', via: 'isOpponentMoveQuestion' } },
  pushOrHold: { computer: 'pushOrHold', tag: 'passive-king-endgame', held: { state: 'na', why: 'a plan read of the ending type, not an answer' }, broken: { state: 'na', why: 'a plan read of the ending type, not an answer' }, askable: { state: 'wired', via: 'isEndgameQuestion' } },
  coachMistake: { computer: 'backwardLook (coach side)', tag: null, held: OPP('the coach\'s own slip'), broken: OPP('the coach\'s own slip'), askable: { state: 'wired', via: 'isOpponentMoveQuestion' } },
  theirMoveCost: { computer: 'theirMoveCost', tag: null, held: OPP('what it cost them'), broken: OPP('what it cost them'), askable: { state: 'wired', via: 'isOpponentMoveQuestion' } },
  theirPurpose: { computer: 'theirPurpose', tag: null, held: OPP('what it stopped'), broken: OPP('what it stopped'), askable: { state: 'wired', via: 'isOpponentMoveQuestion' } },
  theirIntent: { computer: 'moveIntent (their seat)', tag: null, held: OPP('what it prepares'), broken: OPP('what it prepares'), askable: { state: 'wired', via: 'isOpponentMoveQuestion' } },
  fileRace: { computer: 'planRace.fileClaimed', tag: 'passive-rook', held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'studentMoveAnswerLines' } },
  tempo: { computer: 'tempoCount', tag: null, held: OPP('their wasted moves'), broken: OPP('their wasted moves'), askable: { state: 'wired', via: 'isOpponentMoveQuestion' } },
  causalChain: { computer: 'causalChain', tag: 'hung-material', held: { state: 'na', why: 'explains a slip across moves' }, broken: SLIP, askable: { state: 'wired', via: 'isMoveRatingQuestion' } },
  openingIdea: { computer: 'openingStory', tag: null, held: DESC('the masters plan'), broken: DESC('the masters plan'), askable: { state: 'wired', via: 'isPlanQuestion' } },
  planArc: { computer: 'planArc', tag: 'no-plan', held: { state: 'wired', via: "recordHeld ('no-plan' at the student's next move; a board the plan was told on files it prompted — the story's student threads, toldBoards)" }, broken: { state: 'na', why: 'a dropped plan the student was never told is not a miss' }, askable: { state: 'wired', via: 'isPlanQuestion' } },
  openingIdentity: { computer: 'openingStory', tag: null, held: DESC('what the opening is'), broken: DESC('what the opening is'), askable: { state: 'wired', via: 'openingIdentityQuery' } },
  // Names the FAMILIES at the student's fork, never a move: a move made after
  // it answers no skill's question, so it must not turn that move's evidence
  // into "prompted" for every skill (OS-3 review).
  openingRoads: { computer: 'openingStory', tag: null, held: { state: 'na', why: 'names the families at the fork, never a move — it prompts no skill, so the next move stays unaided evidence' }, broken: { state: 'na', why: 'the road chosen is not a mistake' }, askable: { state: 'na', why: "said only on Learn's live board, before the student's choice; Play answers opening questions through the opening lane" } },
  openingChoice: { computer: 'openingStory', tag: null, held: { state: 'na', why: 'no skill tag covers a structure\'s hole yet — nothing on the record to answer' }, broken: { state: 'na', why: 'the road the student chose is not a mistake' }, askable: { state: 'na', why: "said only on Learn's live board; Play answers opening questions through the opening lane" } },
  openingCost: { computer: 'openingStory', tag: null, held: { state: 'na', why: 'names the price a structure carries — the question is posed here, answered by openingChoice' }, broken: { state: 'na', why: 'no skill tag covers a structure\'s hole yet — nothing on the record to answer' }, askable: { state: 'wired', via: 'isPlanQuestion' } },
  openingTheirs: { computer: 'openingStory', tag: null, held: OPP('their setup or the hole their move gave away'), broken: OPP('their setup or the hole their move gave away'), askable: { state: 'wired', via: 'isPlanQuestion' } },
  openingStory: { computer: 'openingStory', tag: null, held: DESC("the coming game's character or the board's plan"), broken: DESC("the coming game's character or the board's plan"), askable: { state: 'wired', via: 'isPlanQuestion' } },
  knownSlip: { computer: 'knownSlip', tag: null, held: { state: 'na', why: 'a known slip is graded as the move\'s own cost by the error lane' }, broken: { state: 'na', why: 'the slip played is filed by the record\'s writers' }, askable: { state: 'na', why: 'said after the move' } },
  moveGains: { computer: 'moveStops', tag: null, held: { state: 'na', why: 'a reading of the move played, no question posed' }, broken: { state: 'na', why: 'what a move stops or cuts is not a mistake by itself' }, askable: { state: 'na', why: 'said after the move' } },
  openingTheory: { computer: 'openingTheoryFacts', tag: null, held: { state: 'na', why: 'theory is knowledge said about a move, not a question the coach posed' }, broken: { state: 'na', why: 'a sideline is not a mistake; a costly departure is graded by the error lane' }, askable: { state: 'na', why: 'said after the move; chat answers book questions through the opening lane' } },
  bookMove: { computer: 'openingSlip', tag: null, held: { state: 'na', why: 'said after the student left the book — playing the book move is not a question the coach posed' }, broken: { state: 'na', why: 'explains a departure the analysis already records (bookDepartureWeakness) — it poses no question of its own' }, askable: { state: 'na', why: 'said after the move; Play answers book questions through the opening lane' } },
  opening: { computer: 'openingDetectionService', tag: null, held: DESC('the opening name'), broken: DESC('the opening name'), askable: { state: 'wired', via: 'isNameOpeningQuestion' } },
  structure: { computer: 'namedPawnStructure', tag: null, held: DESC('the pawn structure'), broken: DESC('the pawn structure'), askable: { state: 'wired', via: 'isPlanQuestion' } },
  pieceQuality: { computer: 'pieceValueRead', tag: 'misplaced-piece', held: DESC('best/worst piece'), broken: DESC('best/worst piece'), askable: { state: 'wired', via: 'isPositionAssessmentQuestion' } },
  commentary: { computer: 'playCommentary', tag: null, held: DESC('the board read'), broken: DESC('the board read'), askable: { state: 'wired', via: 'isPositionAssessmentQuestion' } },
  behavior: { computer: 'danya behaviours', tag: null, held: DESC('a behaviour line'), broken: DESC('a behaviour line'), askable: { state: 'na', why: 'rate-matched commentary, not a question topic' } },
  positional: { computer: 'positionalRead', tag: null, held: DESC('the positional read'), broken: DESC('the positional read'), askable: { state: 'wired', via: 'isPositionAssessmentQuestion' } },
  positionFacts: { computer: 'positionFacts (via coachDecider)', tag: null, held: { state: 'wired', via: 'recordMoveEvidence (capabilitiesPosed)' }, broken: SLIP, askable: { state: 'wired', via: 'isPositionAssessmentQuestion' } },
  character: { computer: 'positionCharacter', tag: null, held: DESC('what the position is about'), broken: DESC('what the position is about'), askable: { state: 'wired', via: 'isPositionAssessmentQuestion' } },
  phase: { computer: 'phaseTransitionDetector', tag: null, held: DESC('the phase change'), broken: DESC('the phase change'), askable: { state: 'wired', via: 'isPhaseQuestion' } },
  structureJudgement: { computer: 'structureReads (pawnJudgement / squareJudgement / planJudgement)', tag: null, held: { state: 'wired', via: 'recordTeachingEvidence' }, broken: SLIP, askable: { state: 'wired', via: 'isPositionAssessmentQuestion' } },
  kingSafety: { computer: 'kingSafety', tag: 'king-stuck-center', held: { state: 'wired', via: 'recordMoveEvidence (capabilitiesPosed)' }, broken: SLIP, askable: { state: 'wired', via: 'isPositionAssessmentQuestion' } },
};

/** The "owed" entries, counted — the number the gate holds to shrink-only. */
export function owedRoles(): string[] {
  const out: string[] = [];
  for (const [lane, r] of Object.entries(COMPUTER_ROLES)) {
    for (const k of ['held', 'broken', 'askable'] as const) if (r[k].state === 'owed') out.push(`${lane}.${k}`);
  }
  return out;
}

/** Lanes spoken BEFORE the student moves (their held half is `PRE`): a move
 *  made after one of them spoke is PROMPTED, never unaided evidence. */
export const SAID_BEFORE_MOVE: ReadonlySet<LearnLane> = new Set([
  ...(Object.keys(COMPUTER_ROLES) as LearnLane[]).filter((l) => COMPUTER_ROLES[l].held === PRE),
  // Warned before the move, and its held half is still recorded — by the
  // board's own question (`capabilitiesPosed`), where an unwarned surface
  // (Play is silent) makes the find unaided.
  'stalemate',
]);
