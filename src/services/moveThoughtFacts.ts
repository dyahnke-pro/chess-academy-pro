// WHAT A MOVE CHANGED, AS FACTS FOR THE ONE COMPOSER (WO-ONE-COACH-01). The
// computers that say what a move does — the briefing's aspects, the move's
// job, the fundamentals, the board teacher, the deep fact, the answer to their
// last move, the trip, the tactic it lands, the stop it makes — each hand over
// a fact with its idea, its squares and its weight, so the composer can lead
// with the one worth most, say a second job, and never say one idea twice.
// The Danya bench (2026-10-30) found the lesson picking the wrong one of these
// (1…h3: "it makes luft" where his note and two other computers said "it keeps
// their bishop off g4") and stacking two that said one thing.
import type { SecondRead } from './secondReads';
import { ownBeforeOf } from './planIdeas';
import { rawFiring } from './firingSwitch';
import { linkFacts } from './factLinks';
import type { GameClock } from './timeTroubleDetector';
import { plyOfFen } from '../utils/plyOfFen';
import { type IntroTense } from '../utils/moveIntro';
import { Chess, type Color, type Square } from 'chess.js';
import { type PrevCaptureContext } from './captureRun';
import { phrasesSpoken, type PhraseMemory } from '../utils/phraseMemory';
import { NO_PROOF, squaresProof, lineProof } from './proof';
import type { DecisiveReason } from './decisiveReason';
import { knownSlipIndexNow, knownSlipsAt, type KnownSlipIndex } from './knownSlips';
import { lineSeatAt } from '../utils/andList';
import { newLessonVoice } from './reviewMoveBriefing';
import { IDEA_FAMILY, depthClaim, type IdeaKind } from './ideaKind';
import { composeThought, mateProven, NOT_LED, ownClaims, type ComposedThought, type ThoughtFact, type ThoughtSource } from './thoughtComposer';
import { placeFact, stakesOf, LOCAL_THREAD, type CoachFact, type CoachFactKind, type FactSeat, type FactGroup } from './coachFact';
import { depthClauses, type DepthClause } from './thinkAloud';
import type { LessonVoice } from './reviewMoveBriefing';
import { keysUnder, STORY_KEY } from './gameStory';
import { type IntentReads } from './moveIntent';
import { refutedAltProof, type RefutedAlternative } from './refutedAlternativeCore';
import { costStakes, isStaked, stakeWc, NO_STAKES } from './factStakes';
import { moverCp, seatCp, wcGap } from './winChance';
import { playedUci } from './planSteps';
import { counterThreatTeaching, planChoiceTeaching, studentMoveTeaching, NAMES_NO_MOVE } from './learnBoardTeaching';
import type { LearnLane } from './learnTurnDoor';
import { readBoard, readBoardAll, readKey, type BoardFact } from './boardComputers';
import { openCentreCapture } from './openCentre';
import { writerFor } from './writerRegister';
import { closeSentence as close, deepTag, thoughtKey, STOCK_PHRASE, type MoveWords } from './thoughtReads';
import { pvLineFromUci } from './pvPlayback';
import { DECISIVE_LINE_CP } from './threatPurpose';
/** A SAN line from a board, as UCI (moves it cannot play end it). */
function sansToUci(fen: string, sans: readonly string[]): string[] {
  const out: string[] = [];
  try { const c = new Chess(fen); for (const s of sans) { const m = c.move(s); out.push(`${m.from}${m.to}${m.promotion ?? ''}`); } } catch { /* stop at the first move that does not play */ }
  return out;
}
import { detectTactics } from './tacticsDetector';
import { historyReachesBoard, openingNameForBoard } from './openingAnnouncement';
import { detectOpeningByOrder } from './openingDetectionService';
import { isWaypointOpening } from './openingIdentity';
import { thinkStepOf } from './thinkingComputers';
import type { ThinkingStep } from './thinkingSteps';
import type { WeighRead } from './weighedMoves';
import { WHY_NOT_PLAYED_COST } from './whyNotMove';
import { consideredTries } from './tryCandidates';
import { DEFAULT_STUDENT_RATING } from './ratingBands';
import { BLUNDER_CP, INACCURACY_CP, MATE_EVAL_VALUE, MISTAKE_CP } from './engineConstants';
import type { AnalysisLine } from '../types';
import { campIdea } from './intoTheirCamp';
import { exchangeSacIdea } from './exchangeSacrifice';
import { majorityIdea } from './pawnMajority';
import { planIdeaKind, chainLeversOf, developNextOf } from './planIdeas';
import type { UnpricedCredit } from './engineConstants';

export interface MoveThoughtInput {
  fenBefore: string;
  san: string;
  /** The game's clocks and ratings (the `GameRecord` fields), where the
   *  surface reads a real game (Review); absent on a lesson line. */
  clock?: GameClock | null;
  /** REQUIRED: the student's record shows they see plain threats
   *  (`StudentRecord.plainThreats` green) — then a plain hit, plainly answered,
   *  is not said. A lesson has no record: false (taught). */
  plainThreatsSeen: boolean;
  /** REQUIRED: the tense the move is introduced in (`moveIntro.IntroTense`):
   *  'now' for a move being shown (a lesson, a question), 'past' for a move
   *  already played (Review's walk), built in that tense where it is made. */
  tense: IntroTense;
  /** REQUIRED — may the words name the move being read? Review, the lessons
   *  and chat name it ("You went for Rxd3, which …"); Learn never names the
   *  student's own move once it is played (LEARN NAMES NO MOVE UNASKED — "the
   *  user knows that, they see it play out"), so there the student's move is
   *  "your move". Their move is named on every surface. */
  namesPlayedMove: boolean;
  /** Whose move it is. Undefined: a caller that does not know whose line
   *  this is — the move is said seat-free ("Nf3: it …"), in the student's
   *  words, as the briefing always did. */
  moverIsStudent: boolean | undefined;
  /** The capture run before this move (a take-back is said as one). */
  prev: PrevCaptureContext;
  /** What follows the move: the taught line, the game's own moves. Null at
   *  the end of a line. */
  line: readonly string[] | null;
  /** The other side's move just before this one, with its board. */
  theirLast: { fenBefore: string; san: string } | null;
  /** Every SAN played before this move, from the line's start. REQUIRED:
   *  the student-move lanes read the game behind the move (which piece took
   *  last, the board a move earlier); a caller with none answers []. */
  /** REQUIRED: the opening's story rides in this thought (a lesson, an
   *  answer). Review says its story through its own lines and answers false,
   *  so it does not pay ~45 ms a move for facts it drops. */
  story: boolean;
  /** REQUIRED: does the thought carry the move's board reads (the king walk,
   *  the moves weighed, the known slips — `WriterSettings.moveReads`)? Review
   *  reads them in its facet builder and says them through its decider. */
  moveReads: boolean;
  /** REQUIRED: the register (`WriterSettings.register`): 'review' about a
   *  finished game, 'live' at a board still in play — the plan race is said
   *  in the present on a live board (learn-mistakes-only bug 9). */
  register: 'review' | 'live';
  /** REQUIRED: does this thought name the opening on the move that makes it
   *  (`WriterSettings.namesOpening`)? */
  namesOpening: boolean;
  /** REQUIRED: what an unpriced move is to the praise rule
   *  (`WriterSettings.unpricedCredit` — a lesson's taught line is credited). */
  unpricedCredit: UnpricedCredit;
  /** REQUIRED: the plies (1-based, of `history` + this move) the grader called
   *  sound, where the game is graded (Review's grades, Learn's prices); null
   *  for an ungraded line (a lesson, a question) — then no move is a
   *  loose-piece habit's evidence, since a sound sacrifice looks loose. */
  soundPlies: ReadonlySet<number> | null;
  history: readonly string[];
  /** The lesson's phrase memory (an idea said in full once, then referred to). */
  phrases: PhraseMemory | null;
  /** THE ENGINE'S READS AROUND THE MOVE (WO-STORY-MATRIX-01 P1-9): the fan
   *  before it, the read after it, and the pass reads where the surface has
   *  them. REQUIRED: a caller with no read answers null, so a computer that
   *  needs the engine is never silently starved (six were, until this). */
  reads: IntentReads | null;
  /** What the move cost its mover against the best move (cp, >= 0), from
   *  one search; null when the surface does not know. */
  costCp: number | null;
  /** The mover's EARLIER moves in this game, what each cost (cp, ≥ 0): the
   *  main mistake so far is relative. Null/absent where the surface does not
   *  know the game's costs (a lesson's taught line). */
  moverPriorCostsCp?: readonly number[] | null;
  /** REQUIRED: may this surface speak opening THEORY (the named opening this
   *  board equals, the book move)? Only where the student asked for it —
   *  Review's Theory button, chat, a lesson (David 2026-11-06: "Keep the
   *  theory part for review only. It belongs in the button"). */
  theory: boolean;
  /** REQUIRED: may this surface say the BOOK'S STATISTICS — the main move or
   *  a sideline by its share, the usual reply, the main line on, how it scores,
   *  how heavy the theory runs, its trend (`WriterSettings.storyTheory`)? The
   *  Review walk answers false: those stay behind its Theory button (hand walk
   *  2026-12-17, R3: "Masters usually answer with c5. Theory continues c5,
   *  knight to f3, d6." read on the walk). The book move's job, the roads at a
   *  fork and the slips are theory, not statistics, and stay with `theory`. */
  bookStatistics: boolean;
  /** 🔴 REQUIRED: does this surface get the SPEED-RUN DEPTH from here
   *  (`thinkAloud.depthClauses` — their habit and yours, keep the tension,
   *  provoke, the trigger, the flaw to stop, the hole a move opened)?
   *
   *  Required rather than defaulted because the honest answer differs per
   *  surface and a default would be wrong for half of them: LEARN already
   *  reads these clauses through `positionFacts` into its turn door, so it
   *  answers FALSE or it hears the whole family twice in two wordings.
   *  REVIEW's walk never touches `positionFacts` at all, so it answers TRUE —
   *  that silence was 59% of his ideas missing from a Review turn (measured
   *  against his four Sicilian speedruns, 2026-12-03). */
  poolDepth: boolean;
}

/** 🔴 WHICH SPEED-RUN CLAUSE BECOMES A FACT ON THE MOVE'S TURN, and under
 *  which fact kind (2026-12-03). A `Record` over every `DepthClause` kind, so
 *  a new clause fails to compile until someone says where it goes — and `null`
 *  is a DECISION, not an omission: that clause is already said on this turn by
 *  a producer closer to it, so letting it in would say the idea twice under
 *  two wordings (82% of the composer's holds are exactly that). The ones held
 *  back are the ones the move's own pool already carries: the line (`bestLine`),
 *  the refuted try and the capture choice (`weighed`), the tactic (`briefing`'s
 *  aspects), the order (`moveGains`' `outFirst`/`orderFirst`), the plan race
 *  and the kick (`picture`), the opening equivalence (`openingTheory`). */
const DEPTH_FACT_KIND: Record<DepthClause['kind'], CoachFactKind | null> = {
  'their-habit': 'speedrun-read', 'your-habit': 'speedrun-read', 'speedrun-read': 'speedrun-read',
  provoke: 'speedrun-read', tension: 'speedrun-read', trigger: 'speedrun-read', 'their-trigger': 'speedrun-read',
  'stop-flaw': 'stop-flaw', 'prevent-test': 'prevent-test', 'hole-access': 'hole-access',
  'king-read': 'king-read', 'their-read': 'their-read', 'attack-pattern': 'attack-pattern',
  timing: 'speedrun-read',
  // Said by a producer already on this turn — see the note above.
  line: null, refuted: null, 'capture-choice': null, tactic: null, 'not-yet': null,
  'plan-race': null, kick: null, equivalence: null,
};

/** The idea each speed-run clause states, in the ONE vocabulary. */
const DEPTH_IDEA: Partial<Record<DepthClause['kind'], IdeaKind>> = {
  'their-habit': 'weakness', 'your-habit': 'weakness', 'speedrun-read': 'tempo',
  provoke: 'tempo', tension: 'tempo', trigger: 'threat', 'their-trigger': 'threat',
  'stop-flaw': 'prevent', 'prevent-test': 'prevent', 'hole-access': 'outpost',
  'king-read': 'king-safety', 'their-read': 'threat', 'attack-pattern': 'attack-king',
  timing: 'order',
};

/** The producer's own importance, 0–100. A habit the opponent keeps repeating
 *  is the most actionable thing on the board; a general read is ordinary. */
const DEPTH_WEIGHT: Partial<Record<DepthClause['kind'], number>> = {
  'their-habit': 66, 'your-habit': 60, 'stop-flaw': 64, trigger: 62, 'their-trigger': 62,
  'attack-pattern': 60, 'prevent-test': 56, 'hole-access': 56, timing: 56,
  tension: 52, provoke: 52, 'king-read': 50, 'their-read': 50, 'speedrun-read': 48,
};

/** 🔴 THE STANDING BOARD READS REVIEW NEVER HAD (2026-12-03). Six registry
 *  computers that need nothing but the board and the seat, every one of them
 *  reachable only through `positionFacts` — so Review, which never calls it,
 *  said none of them, and nor did the lessons. They are not descriptions: each
 *  is a danger or a chance the board is holding that the move did not create
 *  and did not answer.
 *
 *  Measured on his four Sicilian speedruns: of the named wire gap the single
 *  biggest holder was `positionFacts`' own clause set (15 of 21 on sicilian1),
 *  and `computer-reach` put 104 computers out of Review's reach. Calling
 *  `computePositionFacts` per ply would have closed it in one line and paid the
 *  review-prep lag (G4.6) to do it; these six cost a board read each.
 *
 *  Their idea and weight are stated here because these reads encode neither in
 *  their fact id (`thoughtKey` decodes those, and only `moveIdeaFact` writes
 *  them) — so the pool gives them one, rather than a NaN weight sorting last
 *  forever and the wire reading as dead. */
const BOARD_DEPTH: ReadonlyArray<{ key: 'latentDanger' | 'tradeDanger' | 'latentFork' | 'pinPressure' | 'guardRemoval'; idea: IdeaKind; weight: number }> = [
  // A pin or skewer in waiting: their line piece aimed through one of ours.
  { key: 'latentDanger', idea: 'threat', weight: 62 },
  // A capture of ours whose own recapture lines our king up with that piece.
  { key: 'tradeDanger', idea: 'threat', weight: 60 },
  // A fork in waiting: the square a knight would land on, before it lands.
  { key: 'latentFork', idea: 'tactic', weight: 62 },
  // A pin with a pile-on available, and a piece one guard is holding.
  { key: 'pinPressure', idea: 'pressure', weight: 58 },
  { key: 'guardRemoval', idea: 'pressure', weight: 58 },
];

/** The square the move lands on (null when it does not play). */
function landedOf(fenBefore: string, san: string): string | null {
  try { return new Chess(fenBefore).move(san).to; } catch { return null; }
}

/** Every fact a move earns on its own board. */
/** THE NAME THE GAME ALREADY SAID — the one say-once for the opening's name
 *  in a lesson (once a game, on the move that makes it). A lesson narrates
 *  every ply and each new name is said on the move that made it, so the name
 *  already said is the latest name the game held before this move: the board
 *  one ply back, or further back past a waypoint name that is never said. It
 *  read the board TWO plies back, so a name made on one move was said again
 *  on the next (the Center Attack on d4 and again on …exd4). */
/** THE REPLY THAT MADE THIS BOARD — the last move of the history, with the
 *  board it was played on. The critical-moment count is about the board
 *  BEFORE the move weighed, so its anchor is the move before it, never the
 *  move itself (the locked video, 30.Qe6: "After their queen to e6, exactly
 *  one move keeps the win" — the student's own queen, called theirs). Null on
 *  the first move or a history that does not replay. */
export function replyBefore(history: readonly string[]): { san: string; fenBefore: string } | null {
  if (history.length === 0) return null;
  try {
    const c = new Chess();
    for (const s of history.slice(0, -1)) c.move(s);
    const fenBefore = c.fen();
    return { san: c.move(history[history.length - 1]).san, fenBefore };
  } catch { return null; }
}

export function lastSaidOpening(history: readonly string[]): string | null {
  const fens: string[] = [];
  try { const c = new Chess(); for (const s of history) { c.move(s); fens.push(c.fen()); } } catch { return null; }
  for (let k = history.length; k > 0; k -= 1) {
    const name = openingNameForBoard(detectOpeningByOrder(history.slice(0, k)), fens[k - 1], k).det?.name ?? null;
    if (name && !isWaypointOpening(name)) return name;
  }
  return null;
}

// THE IDEA A BOARD LESSON IS ABOUT (reboard, 8O4#30): a lesson is a plan by
// default, but one about a single piece or tactic is that idea — said beside
// the move's plan, never held as the same idea as it.
const SITUATION_IDEA: Readonly<Record<string, IdeaKind>> = {
  // work-b29 purpose: the count's capture and the guard taken first are a win of material.
  'count-take': 'win-material', 'guard-off': 'win-material',
  'opens-king-diagonal': 'weakness', 'granite-bishop': 'diagonal', 'pawn-on-bishop-colour': 'weakness', 'dislodge-guard': 'tactic', 'removes-defender': 'tactic',
  'discovered-checks': 'tactic', 'underpromote-mate': 'promote',
};
function situationIdea(claims: readonly string[]): IdeaKind {
  for (const c of claims) { const id = c.split(':')[1]; if (c.startsWith('situation:') && id && SITUATION_IDEA[id]) return SITUATION_IDEA[id]; }
  return 'plan';
}

/** The engine's line (UCI) after a move, as SAN from the board after it, up
 *  to the first move that does not play; null with no line. */
function engineSanLine(fenAfter: string, uci: readonly string[] | null): string[] | null {
  if (!uci || uci.length === 0) return null;
  const c = new Chess(fenAfter);
  const out: string[] = [];
  for (const u of uci) {
    try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
  }
  return out.length ? out : null;
}

export function moveThoughtFacts(i: MoveThoughtInput): ThoughtFact[] {
  let fenAfter: string;
  let from: string;
  let to: string;
  try {
    const c = new Chess(i.fenBefore);
    const m = c.move(i.san);
    fenAfter = c.fen();
    from = m.from;
    to = m.to;
  } catch {
    return [];
  }
  const mine = i.moverIsStudent !== false;
  const seat: 'student' | 'opponent' = mine ? 'student' : 'opponent';
  // HOW THE MOVE IS SAID — the writer settings every read of the one registry
  // takes (`MoveWords`): its seat, its tense, whether the words may name it.
  // The words around the move rotate, said like a person (`moveIntro`); the
  // student's move is unnamed where the surface does not name it.
  const words: MoveWords = { fenBefore: i.fenBefore, san: i.san, moverIsStudent: i.moverIsStudent, tense: i.tense, namesPlayedMove: i.namesPlayedMove };
  const facts: ThoughtFact[] = [];
  // A LESSON SHOWS THE LINE IT TEACHES: the student asked to be walked
  // through it, so no fact here names a move they have yet to find
  // (`CoachFact.namesStudentMove`). Each read is the one registry's fact: its
  // claim is THIS move's idea on its squares, its idea and weight ride its key
  // (`thoughtKey`), and the step it speaks in follows from its kind.
  const push = (fs: readonly CoachFact[], source: ThoughtSource): void => {
    for (const f of fs) {
      const k = thoughtKey(f);
      // A fact that does not carry its idea (built as a plain fact, not by
      // `moveIdeaFact`) is refused here and named, never handed on: an
      // idea-less fact threw at the composer and silenced a whole Review
      // game (offMainRoad, 475QvJRimkI). Push such a computer with its idea.
      if (!(k.idea in IDEA_FAMILY) || !Number.isFinite(k.weight)) { console.warn(`moveThoughtFacts: ${f.computer} fact pushed without its idea — push it with one`); continue; }
      facts.push({ ...f, source, idea: k.idea, weight: k.weight, restates: k.restates || routineMove(f, k.idea, source) });
    }
  };

  // THE BRIEFING'S ASPECTS — the threat, the material, the trade, the tactic,
  // the check, the promotion, the king cover, the structure made or conceded.
  // WHAT THE SURFACE KNOWS COMES AFTER THE MOVE (task 172): the engine's line
  // after it and the line the surface goes on with (the taught line, the
  // game). A capture's gain is said only when it stands in every one of them.
  const follow: string[][] = [];
  const engineAfter = i.reads?.after[0]?.moves ?? [];
  if (engineAfter.length > 0) {
    const sans: string[] = [];
    try { const c = new Chess(fenAfter); for (const u of engineAfter) sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { /* the playable prefix */ }
    if (sans.length > 0) follow.push(sans);
  }
  // The line a lesson or an answer SHOWS is the line the student sees next; a
  // game already played (Review, 'past') went on with moves a later slip of
  // either side changed, so there only the engine's line counts.
  if (i.tense === 'now' && i.line && i.line.length > 0) follow.push([...i.line]);
  const aspects = readBoardAll('moveAspect', { words, prev: i.prev, follow, phrases: i.phrases });
  if (aspects.some((f) => f.kind === 'checkmate')) {
    push(aspects, 'briefing');
    // EVERY MATE ON THE BOARD (his "two mates in one, look for both"): the
    // other moves that mated, said behind the mate — the choices it had.
    if (i.moverIsStudent !== undefined) {
      const student = mine ? sideOf(i.fenBefore) : sideOf(fenAfter);
      for (const f of readBoardAll('everyMate', { fenBefore: i.fenBefore, san: i.san, student })) {
        facts.push({ ...f, namesStudentMove: false, source: 'boardRead', idea: 'choice', weight: 70 });
      }
      // THE LESSON A MATE TEACHES (D7sb#139, "do not be afraid to promote to a
      // rook when it is mate"): the board-state lessons that read the mating
      // move itself — the rest of the turn's reads have nothing after mate.
      for (const f of readBoardAll('situationLesson', { fenBefore: i.fenBefore, san: i.san, student, history: i.history, lines: i.reads?.after.length ? i.reads.after.map((l) => ({ evaluation: l.evaluation, mate: l.mate ?? null, moves: l.moves })) : null }).filter((x) => x.claims.some((c) => c.startsWith('situation:underpromote-mate')))) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'plan', weight: 66 });
      }
    }
    return facts;
  }
  push(aspects, 'briefing');
  const threatAspect = aspects.find((f) => f.kind === 'aspect-threat');

  // WHAT THE MOVE THREATENS, DEEPER (fix 3, 2026-11-13): the one-move threat
  // above is the briefing's; a threat two or three moves long is read off the
  // null-move line. Not on a costly move: its line is what it allows, said below.
  if (!threatAspect && i.reads && i.reads.passAfter.length > 0 && (i.costCp === null || i.costCp < MISTAKE_CP)) {
    const mover = sideOf(i.fenBefore);
    const studentWB: 'w' | 'b' = mine || i.moverIsStudent === undefined ? mover : mover === 'w' ? 'b' : 'w';
    push(readBoardAll('moveThreatDeep', { words, reads: { before: i.reads.before, after: i.reads.after, passAfter: i.reads.passAfter }, student: studentWB }), 'moveThreat');
  }

  // WHAT A COSTLY MOVE ALLOWS (fix 1, 2026-11-13): a move the engine grades a
  // mistake or worse is said with the line that punishes it, both seats from
  // the student's. The Stafford's Bxd8 said "it wins a queen for a bishop" and
  // nothing of …Bxf2+ Ke2 Bg4#.
  const after0r = i.reads?.after[0];
  // A MOVE THAT WALKS INTO A FORCED MATE costs everything, though no
  // centipawn number says so (a mate read has none — bench 2026-11-13: the
  // Scandinavian's 3.Ke2?? allowing …Qe4# was said to "prepare Qe1").
  const moverOfMove = sideOf(i.fenBefore);
  const matedAfter = (l: AnalysisLine | undefined): boolean => !!l && l.mate !== null && l.mate !== undefined && (moverOfMove === 'w' ? l.mate < 0 : l.mate > 0);
  const allowsMate = matedAfter(after0r) && !matedAfter(i.reads?.before[0]);
  const costOrMate = allowsMate ? Math.max(i.costCp ?? 0, MATE_EVAL_VALUE) : i.costCp;
  // A mistake or worse: what it allows is the lesson, not what it stops.
  const losesBig = costOrMate !== null && costOrMate >= MISTAKE_CP;
  // A BLUNDER IS NOT PRAISED (round-2 read 2026-11-13: …e6?? dropping the
  // queen to Bxd8 opened with "it opens the diagonal for your bishop"). Its
  // development and board points are dropped; what it loses is the lesson.
  const blunder = costOrMate !== null && costOrMate >= BLUNDER_CP;
  if (costOrMate !== null && costOrMate >= MISTAKE_CP && after0r && after0r.moves.length > 0) {
    const mover = sideOf(i.fenBefore);
    const studentWB: 'w' | 'b' = mine ? mover : mover === 'w' ? 'b' : 'w';
    push(readBoardAll('moveAllows', { words, student: studentWB, costCp: costOrMate, after: after0r, against: i.reads?.before[0]?.moves ?? null }), 'costReason');
  }

  // THE MOVE'S JOB, from the speaker's seat (a take-back reads the capture
  // before it), said once in full a lesson or a game and then rotated.
  push(readBoardAll('moveJobRead', { words, theirLast: i.theirLast, follow, phrases: i.phrases }), 'moveJob');

  // THE FUNDAMENTALS, both seats (WO-ONE-COACH-01 Build 4: Danya explains the
  // opponent's move on 2,189 of his 7,477 notes). A blunder's are not said.
  if (!blunder) push(readBoardAll('moveFundamentals', { words, follow }), 'fundamental');

  // THE BOARD TEACHER — the move's idea on the board, from the speaker's seat.
  if (!blunder) push(mine ? readBoardAll('boardTeacherOwn', { words, phrases: i.phrases }) : readBoardAll('boardTeacherTheirs', { words, phrases: i.phrases }), 'boardTeacher');

  // THE DEEP FACT — what the move made possible down the line, its line drawn.
  const deep = (mine ? readBoardAll('studentDeepFact', { words, line: i.line }) : readBoardAll('theirDeepFact', { words, line: i.line }))[0] ?? null;
  if (deep) push([deep], 'deepFact');
  const deepAt = deep ? deepTag(deep) : null;

  // THE ANSWER TO THEIR LAST MOVE — what it aimed at, and how this meets it,
  // from the move's own point (what it sets up, else what it threatens).
  push(readBoardAll('binding', { words, theirLast: i.theirLast, plainSeen: i.plainThreatsSeen, point: deepAt?.target ?? (threatAspect ? thoughtKey(threatAspect).tag || null : null) }), 'binding');

  // WHAT THEIR MOVE AIMS AT, on their move (WO-STORY-MATRIX-01 P1-9): an aim
  // the student has to answer that the reply in the line does not answer. It
  // weighs least of the move's facts.
  if (i.moverIsStudent === false) push(readBoardAll('theirAim', { words, line: i.line, plainSeen: i.plainThreatsSeen }), 'theirAim');

  // OPENING THEORY, CALCULATED (David 2026-11-12: "I want the gap filled"):
  // the masters' games at this board. Their move's expected reply is the
  // student's next move: a surface that may not name it holds it.
  push(readBoardAll('openingTheory', { words, history: i.history, student: mine ? sideOf(i.fenBefore) : (sideOf(i.fenBefore) === 'w' ? 'b' : 'w'), statistics: i.bookStatistics }), 'openingTheory');
  // THE SIDELINE'S PRACTICAL FRAME (Builder 5, Danya gold 475QvJRimkI#83):
  // once a game, where the book thins with the side that chose it to move.
  // Its fact is not a move-idea fact (no move words), so it carries its idea
  // here: the book's frame is theory (an idea-less fact threw at the composer
  // and silenced every Review move of the game, 475QvJRimkI).
  for (const f of readBoardAll('offMainRoad', { history: [...i.history, i.san], student: mine ? sideOf(i.fenBefore) : (sideOf(i.fenBefore) === 'w' ? 'b' : 'w'), statistics: i.bookStatistics })) {
    facts.push({ ...f, source: 'openingTheory', idea: 'theory', weight: 38, restates: false });
  }

  // A PIECE OUT BEFORE ITS PAWN SHUTS IT IN (gap B1), and THE ORDER read off
  // the board: the mover's next move in the line, played first, would let them
  // pin, fork or kick — this order does not.
  const orderLine = i.line ?? follow[0] ?? [];
  const outFirst = readBoardAll('outFirst', { words, line: orderLine });
  push(outFirst, 'moveGains');
  if (outFirst.length === 0) push(readBoardAll('orderFirst', { words, line: orderLine, fan: i.reads?.before ?? [] }), 'moveGains');

  // 🔴 THE SPEED-RUN DEPTH, ON EVERY SURFACE THAT READS A MOVE (2026-12-03).
  // `depthClauses` is Naroditsky's own habits of thought read off the board,
  // and it was reachable only through `positionFacts` — which Review's walk
  // never calls. So on the surface whose whole job is the deep dive, their
  // habit, your habit, keep the tension, provoke, the trigger, the flaw to
  // stop and the hole a move opened were all silent. Measured against his four
  // Sicilian speedruns: 59% of his ideas were in NO fact on a Review turn.
  // It comes in HERE, as facts on the move's own pool, so it ranks and
  // says-once with everything else instead of becoming a second voice.
  if (i.poolDepth) for (const c of depthClauses({
    fen: i.fenBefore,
    history: i.history,
    topLines: i.reads?.before ?? [],
    // The board is read BEFORE the move this turn narrates: the reads about
    // "your next move" speak of the move played.
    played: i.san,
    studentColor: mine ? sideOf(i.fenBefore) : sideOf(i.fenBefore) === 'w' ? 'b' : 'w',
    nameMove: i.namesPlayedMove,
    theory: i.theory,
    sound: i.soundPlies,
    ...(i.theirLast ? { lastOpponentMove: i.theirLast } : {}),
  })) {
    const kind = DEPTH_FACT_KIND[c.kind];
    if (!kind) continue; // said by another producer on this turn — see the table
    facts.push({
      ...placeFact(kind, seat), id: `speedRun:${c.kind}:${facts.length}`,
      computer: 'depthClauses', source: 'speedRun', idea: DEPTH_IDEA[c.kind] ?? 'tempo',
      text: c.text, squares: c.squares ?? [], weight: DEPTH_WEIGHT[c.kind] ?? 50,
      thread: LOCAL_THREAD, stakes: stakesOf(kind, c.stakes ?? null), seat, fen: i.fenBefore,
      proof: c.proof ?? NO_PROOF.description,
      namesStudentMove: (c.namesStudentMove ?? NAMES_NO_MOVE) !== NAMES_NO_MOVE,
      claims: [c.claim ?? depthClaim(c.kind, c.squares ?? [], i.fenBefore)],
      ...(c.lines ? { lines: c.lines } : {}),
      ...(c.motif ? { motif: c.motif } : {}),
    });
  }

  // …AND THE STANDING BOARD READS (`BOARD_DEPTH`), on the board the move made.
  // Same flag, same reason: nothing else reads them for Review or the lessons.
  if (i.poolDepth) {
    const studentSide: 'w' | 'b' = mine || i.moverIsStudent === undefined
      ? sideOf(i.fenBefore) : sideOf(i.fenBefore) === 'w' ? 'b' : 'w';
    for (const { key, idea, weight } of BOARD_DEPTH) {
      for (const f of readBoardAll(key, { fen: fenAfter, student: studentSide, landed: landedOf(i.fenBefore, i.san) })) {
        facts.push({ ...f, source: 'boardDepth', idea, weight,
          claims: f.claims.length > 0 ? f.claims : [depthClaim(f.kind, f.squares, fenAfter)] });
      }
    }
    // WHAT THEY WANT, off the engine's read of the board the move made
    // (`buildOpponentIntent`) — the opponent's own best idea, said as a fact
    // and not as a line. Learn's door and chat have read this since
    // WO-STORY-MATRIX-01; Review and the lessons never did.
    const afterLines = i.reads?.after ?? [];
    if (afterLines.length > 0) {
      for (const f of readBoardAll('opponentIntent', { fen: fenAfter, topLines: afterLines as never, student: mine ? sideOf(i.fenBefore) : sideOf(fenAfter) })) {
        facts.push({ ...f, source: 'boardDepth', idea: 'threat', weight: 64,
          claims: f.claims.length > 0 ? f.claims : [depthClaim(f.kind, f.squares, fenAfter)] });
      }
    }
    // A FORK IN THE ROAD, said as one ("slow down — this is the moment"). The
    // app has computed which moments pose a real question since
    // `criticalityScan` and never said so on Review (G4.5.16).
    const beforeLines = i.reads?.before ?? [];
    if (beforeLines.length > 0) {
      for (const f of readBoardAll('criticalMoment', {
        fen: i.fenBefore, topLines: beforeLines as never, mover: sideOf(i.fenBefore),
        studentToMove: mine, ply: i.history.length, anchor: replyBefore(i.history), critical: true, rating: DEFAULT_STUDENT_RATING,
      })) {
        facts.push({ ...f, source: 'boardDepth', idea: 'choice', weight: 70,
          claims: f.claims.length > 0 ? f.claims : [depthClaim(f.kind, f.squares, i.fenBefore)] });
      }
    }
    // THE PIECE MANEUVERS THE BOARD OFFERS: an x-ray through a piece, a
    // knight's route to an outpost, a rook lift, a fianchetto, a blockade. The
    // one gap the wiring sweep left — every other "missing computer" already
    // reached Review (docs/computer-reach.json); these five were readers chat
    // rendered privately as four ideas in one list. One fact each, and each
    // carries its goal wording, so Learn says where a piece belongs without
    // naming the route.
    for (const f of readBoardAll('maneuvers', { fen: fenAfter, student: studentSide, namesMoves: i.namesPlayedMove })) {
      facts.push({ ...f, source: 'boardDepth', idea: 'route', weight: 52,
        claims: f.claims.length > 0 ? f.claims : [depthClaim(f.kind, f.squares, fenAfter)] });
    }
    // Their king still in the middle with the centre open.
    for (const f of readBoardAll('centralKingDanger', { fen: fenAfter, student: studentSide, namesMoves: i.namesPlayedMove, lines: i.reads?.after.length ? i.reads.after.map((l) => ({ moves: l.moves, cp: l.mate == null ? l.evaluation : null, mate: l.mate ?? null })) : null })) {
      facts.push({ ...f, source: 'boardDepth', idea: 'attack-king', weight: 60,
        claims: f.claims.length > 0 ? f.claims : [depthClaim(f.kind, f.squares, fenAfter)] });
    }
    // The plan this board offers, with its trump.
    for (const f of readBoardAll('boardPlans', { fen: fenAfter, student: studentSide, withTrump: true,
      // `planIdeas` reads this board too (below, on the engine's lines after
      // the move) and owns a break that is a chain lever.
      // Where the surface may name the student's moves: `planIdeas` has no
      // goal wording, and Learn says this read's held form instead.
      planOwnsBreaks: (i.reads?.after.length ?? 0) > 0 && i.namesPlayedMove })) {
      facts.push({ ...f, source: 'boardDepth', idea: 'plan', weight: 54,
        claims: f.claims.length > 0 ? f.claims : [depthClaim(f.kind, f.squares, fenAfter)] });
    }
  }

  // TWO PIECES HANGING: SELL THE ONE YOU CANNOT SAVE (desperado), and A CHECK
  // THAT GOES NOWHERE.
  push(readBoardAll('desperadoMove', { words, bestUci: i.reads?.before[0]?.moves[0] ?? null, lines: i.reads?.before ?? [] }), 'desperado');
  push(readBoardAll('takesFirstMove', { words, bestUci: i.reads?.before[0]?.moves[0] ?? null, lines: i.reads?.before ?? [] }), 'desperado');
  push(readBoardAll('emptyCheckMove', { words, costCp: i.costCp, replyUci: i.reads?.after[0]?.moves[0] ?? null }), 'emptyCheck');

  // THE TRADES (Danya speedruns, S4): the even trade offered while ahead, the
  // rook trade for an open file, the trade into a won pawn ending, and the
  // trade on offer kept off the board for a reason the board proves — each
  // read off the engine lines around the move, through the one registry.
  if (i.reads) {
    const mover = sideOf(i.fenBefore);
    const studentWB: 'w' | 'b' = mine ? mover : mover === 'w' ? 'b' : 'w';
    const a0: AnalysisLine | null = i.reads.after.length > 0 ? i.reads.after[0] : null;
    const afterCp = a0 ? (a0.mate != null ? (a0.mate > 0 ? 1 : -1) * MATE_EVAL_VALUE : a0.evaluation) * (mover === 'w' ? 1 : -1) : null;
    const priorMove = (() => {
      if (!i.theirLast) return null;
      try { const m = new Chess(i.theirLast.fenBefore).move(i.theirLast.san); return { to: m.to, captured: m.captured ?? null }; } catch { return null; }
    })();
    const base = { fenBefore: i.fenBefore, san: i.san, student: studentWB, costCp: i.costCp };
    // The move's cost from one search, or — where the surface priced nothing
    // (chat's "why that move?") — read off the fan before it when the move is
    // in it: the best line's score less the move's own.
    const b0 = i.reads.before[0];
    const playedUci = (() => { try { const m = new Chess(i.fenBefore).move(i.san); return `${m.from}${m.to}${m.promotion ?? ''}`; } catch { return null; } })();
    const playedLine = playedUci ? i.reads.before.find((l) => l.moves[0] === playedUci) : undefined;
    const costHere = i.costCp ?? (b0 && playedLine ? Math.max(0, seatCp(b0, mover) - seatCp(playedLine, mover)) : null);
    const trades = [
      ...readBoardAll('tradeOffer', { ...base, afterCp }).map((f) => ({ f, idea: 'trade' as IdeaKind, weight: 64 })),
      ...readBoardAll('fileTrade', { ...base, line: a0?.moves ?? null, unpricedCredit: i.unpricedCredit }).map((f) => ({ f, idea: 'file' as IdeaKind, weight: 66 })),
      ...readBoardAll('pawnEndingTrade', { ...base, after: a0 }).map((f) => ({ f, idea: 'trade' as IdeaKind, weight: 70 })),
      ...readBoardAll('tradeKept', { fenBefore: i.fenBefore, san: i.san, student: studentWB, before: i.reads.before, priorMove, theirLast: i.theirLast }).map((f) => ({ f, idea: 'choice' as IdeaKind, weight: 58 })),
      // THE KEY DEFENDER (Danya group 6): the trade that takes off the piece
      // doing a job no other piece of theirs does, with the engine's word.
      ...readBoardAll('keyDefender', { ...base, costCp: costHere, after: a0 }).map((f) => ({ f, idea: 'trade' as IdeaKind, weight: 68 })),
    ];
    for (const { f, idea, weight } of trades) facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea, weight });
    // PRACTICAL CHANCES (Danya group 7): worse, the move makes them find
    // something — one good reply, a grab that gives the edge back, or a long
    // way through — read on the engine's replies to it.
    {
      const standCp = b0 && b0.mate == null ? seatCp(b0, mover) : null;
      for (const f of readBoardAll('practicalChance', { fenBefore: i.fenBefore, san: i.san, student: studentWB, reads: { moverCp: standCp, costCp: costHere, after: i.reads.after } })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'choice', weight: 70 });
      }
    }
  }

  // TRANSPOSITION AND ANALOGY (gaps A7, A11): "this transposes into the
  // Exchange French"; "a reversed Sicilian". THE MASTERS' BREAK THE MOVE
  // PREPARES (David 2026-10-27, "the a3 Sicilian"): the move's own job, read
  // in the composer like every other.
  push(readBoardAll('transposition', { words, history: i.history, after: i.reads?.after ?? [] }), 'openingTheory');
  push(readBoardAll('mastersBreak', { words, history: i.history }), 'openingTheory');

  // THE STRUCTURE BY NAME, WITH ITS PLANS (gap D1): said when the move
  // creates it, from the student's seat.
  push(readBoardAll('structureFormed', { words }), 'structureLines');
  // THE STRUCTURE IN THE MASTERS' GAMES (mirror PmStO-m1Eu4 #33 #30 #59 #229 #2): counts, said with the count.
  push(readBoardAll('structureStats', { words, student: mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b', statistics: i.bookStatistics, lines: [...(i.reads?.before ?? []), ...(i.reads?.weigh ?? [])] }), 'structureLines');
  // THE ROADS ANOTHER MOVE ORDER OPENS (mirror PmStO-m1Eu4 #3, #0).
  push(readBoardAll('altMoveRoads', { words, history: i.history, statistics: i.bookStatistics }), 'openingTheory');
  // THE ATTACKER TRADED OFF AS IT ARRIVES (mirror PmStO-m1Eu4 #73).
  if (i.reads) push(readBoardAll('lineTradeOff', { words, student: mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b', before: i.reads.before }), 'studentMove');
  // THE QUEEN'S FIRST STEP (mirror PmStO-m1Eu4 #44).
  push(readBoardAll('queenFirstStep', { words }), 'studentMove');
  // THE ORDER THAT PREPARED THE MOVE (danya b3r6): the bishop out before the
  // chain closed, the retreat square an own pawn made earlier.
  push(readBoardAll('orderPrepared', { words, history: i.history, after: i.reads?.after ?? [] }), 'moveOrder');
  // A GUARD TAKEN AWAY (danya b3r6): the pawn's step leaves an own piece looser.
  push(readBoardAll('guardThin', { words, student: mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b' }), 'studentMove');
  // THE PLAN IN EVERY LINE (danya b3r6): the same follow-up after each of their top answers.
  if (i.reads) push(readBoardAll('planEveryLine', { words, after: i.reads.after }), 'planChoice');
  push(readBoardAll('rookPasserPath', { words, student: mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b' }), 'studentMove');
  push(readBoardAll('shieldAimRead', { words, student: mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b' }), 'studentMove');
  if (i.reads) push(readBoardAll('checkFirstRead', { words, student: mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b', after: i.reads.after }), 'studentMove');
  push(readBoardAll('boxedPieceRead', { words, student: mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b' }), 'studentMove');
  if (i.reads) push(readBoardAll('replyPushStoppedRead', { words, student: mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b', before: i.reads.before, passBefore: i.reads.passBefore ?? [] }), 'studentMove');

  // THE OPENING'S STORY in the lesson (infrastructure item 2, 2026-11-12):
  // the fork ahead, the road chosen and its price, their setup, the coming
  // game's character, the key break and the plan — the same computer Learn and
  // Review read (`openingStory`), so a lesson says the opening's ideas, not
  // only each move's. A lesson shows its line, so its moves may be named.
  {
    const studentColor: 'w' | 'b' = mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b';
    // THE NAME FIRST, as news on the move that makes it (gold labels
    // 2026-12-06: his speed runs open on "it's a Caro-Kann", "this is the
    // Fantasy Variation"; no lesson said it). The same computer Review names
    // it with (`openingNamed`); what the game already called it is the latest
    // name before this move (`lastSaidOpening`), so the name is said once, on
    // the move that made it.
    if (i.story && i.namesOpening) {
      const after = [...i.history, i.san];
      // The move order names the opening only when it IS this board's game:
      // a board inside a line with no game history handed over replays to
      // another board ("b3" alone read as the Nimzo-Larsen, 6si_sctYAS0#163).
      const { det, transposed } = openingNameForBoard(historyReachesBoard(after, fenAfter) ? detectOpeningByOrder(after) : null, fenAfter, after.length);
      if (det) {
        const spokenName = lastSaidOpening(i.history);
        for (const f of readBoardAll('openingNamed', { det, history: after, spokenName, student: studentColor, transposed, fen: fenAfter, roads: true })) {
          facts.push({ ...f, namesStudentMove: false, source: 'openingStory', idea: 'plan', weight: 38 });
        }
      }
    }
    for (const f of i.story ? readBoardAll('openingStory', { history: [...i.history, i.san], fen: fenAfter, student: studentColor, namesStudentMoves: true, theory: i.theory }) : []) {
      facts.push({ ...f, namesStudentMove: false, source: 'openingStory', idea: 'plan', weight: 38 });
    }
  }

  // THE KNOWN MISTAKES AND TRAPS (gaps C1-C2, David 2026-11-12: "You can
  // have coach state those lines and tactics … Let's not hold anything
  // back"): the club index's slip at this board — the move played, if it is
  // one, with its punishment; else the slip waiting at the board it reached.
  // Read through the registry's one door. Review reads the same rows from its
  // own facet builder, so it skips these here (`source` 'knownSlip').
  {
    // The club index once loaded; the curated gems answer before it and where
    // it holds nothing for a board (`knownSlipsAt`).
    const index = knownSlipIndexNow();
    if (i.moveReads) {
      const studentColor: 'w' | 'b' = mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b';
      for (const f of knownSlipReads({ fenBefore: i.fenBefore, fenAfter, san: i.san, next: i.line?.[0] ?? null, student: studentColor, index, graded: null, told: i.history.length })) {
        facts.push({ ...f, source: 'knownSlip', idea: 'tactic', weight: 64 });
      }
    }
  }

  // THE ONLY MOVE (gap B6): said with the next best and what it gives up.
  push(readBoardAll('onlyMoveRead', { words, fan: i.reads?.before ?? [] }), 'moveGains');

  // WHAT THE MOVE CUTS (gap B3), THE CAGE (Danya, 32.e4) and WHAT IT STOPS
  // (gap B2), both seats. A MOVE THAT LOSES BIG IS NOT CREDITED with the cage
  // or what it stops (bench 2026-11-13: Bxe6+?? "stops …h6").
  push(readBoardAll('moveCut', { words }), 'moveGains');
  if (!losesBig) push(readBoardAll('moveCage', { words }), 'moveGains');
  if (!losesBig) push(readBoardAll('moveGains', { words }), 'moveGains');
  // THEIR BREAK, STOPPED ("a5, stopping b4"): the pawn break their side
  // plays in master games from here, which the move makes lose material.
  push(readBoardAll('moveStopsBreak', { words, history: i.history }), 'moveGains');

  // THE PIECE'S TRIP down the line that follows (not the deep fact's walk).
  push(readBoardAll('moveRoute', { words, line: i.line, skipFrom: deepAt?.from ?? null }), 'pieceRoute');
  // WHAT THE MOVE IS FOR (`purposeIdeas`): the room it clears, where the
  // piece heads, the x-ray, the pin it steps out of, the pressure it adds, two
  // threats at once, the kick it is safe from, the guard it takes over, the
  // king step that came first — read off the board and the lines after it.
  {
    const studentSeat: 'w' | 'b' = mine ? sideOf(i.fenBefore) : sideOf(fenAfter);
    push(readBoardAll('purposeIdeas', { words, student: studentSeat, lines: follow, reads: i.reads }), 'moveGains');
  }
  // THE KNIGHT IN FRONT OF ITS C-PAWN (`cPawnShut`, bot B video 6): the
  // c3-and-d4 centre a knight on c3 rules out. Board only, both seats.
  push(readBoardAll('cPawnShut', { words }), 'moveGains');
  // THE KICK THAT CAN WAIT (`kickWaits`, bot B video 6): the move first, the
  // pawn kick next, both orders about the same by the engine.
  push(readBoardAll('kickWaits', { words, reads: i.reads }), 'moveOrder');
  // THE ROUTE TO PILE ON (`routePileOn`, bot B video 6): the piece's next
  // square in the engine's line adds a second attacker on a unit of theirs.
  if (i.reads?.after[0]) push(readBoardAll('routePileOn', { words, line: i.reads.after[0].moves }), 'pieceRoute');
  // NO WAY IN FOR THE ROOKS (`noRookEntry`, bot B video 6): two minors
  // against a rook, every open-file square in the minor side's half held.
  if (i.reads?.after.length) push(readBoardAll('noRookEntry', { words, student: mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b', after: i.reads.after }), 'moveGains');

  // NOT YET — FIRST THIS (his "I didn't take on h4 right away; Be5 first"):
  // the one in-between detector, said about the move just played. Both seats.
  if (i.line && i.line.length >= 2) {
    for (const f of readBoardAll('notYet', { words, line: i.line, fan: i.reads?.before ?? [] })) facts.push({ ...f, source: 'notYet', idea: 'order', weight: 70 });
  }

  // THE ORDER MATTERS (`moveOrder`, census #1): the mover's follow-up played
  // first would have run into an answer that costs material or mates.
  const ff = i.reads?.followFirst;
  const xLine = i.reads?.after[0];
  if (ff && xLine && i.moverIsStudent !== undefined) {
    for (const one of [ff, ...(i.reads?.followFirstAlts ?? [])]) {
      for (const f of readBoardAll('followUpFirst', { words, followFirst: one, line: xLine })) facts.push({ ...f, source: 'moveOrder', idea: 'order', weight: 70 });
    }
  }
  // THE OTHER LINES' FOLLOW-UPS (work-b29): the same order read against the
  // follow-up of each other top line after the move.
  for (const more of i.reads?.followFirstMore ?? []) {
    if (i.moverIsStudent === undefined || (ff && more.uci === ff.uci && more.line !== more.xLine)) continue;
    // The move is worth what its BEST line says, not what another line —
    // one where they answer weakly — says (v6b F11: after …Bxb4 the third
    // line, Rxd8, made …Bxb4 look two pawns better than …Qf6, the engine's
    // best). The other line's moves stay; its value is the best line's.
    const xl = xLine ? { ...more.xLine, evaluation: xLine.evaluation, mate: xLine.mate } : more.xLine;
    for (const f of readBoardAll('followUpFirst', { words, followFirst: { uci: more.uci, line: more.line }, line: xl })) facts.push({ ...f, source: 'moveOrder', idea: 'order', weight: 66 });
  }
  // THE ORDER ON THE BOARD AHEAD (work-b29, David 2026-12-09: "X before Y, and
  // why the other order fails"): the side to move's best move before its
  // follow-up in the same line, the follow-up played first read by the engine.
  const nff = i.reads?.nextFollowFirst;
  const next = i.reads?.after[0];
  if (nff && next && next.moves.length >= 3 && i.moverIsStudent !== undefined) {
    let bestSan: string | null = null;
    try { bestSan = new Chess(fenAfter).move({ from: next.moves[0].slice(0, 2), to: next.moves[0].slice(2, 4), promotion: next.moves[0][4] }).san; } catch { bestSan = null; }
    if (bestSan) {
      const nextWords: MoveWords = { fenBefore: fenAfter, san: bestSan, moverIsStudent: !i.moverIsStudent, tense: i.tense, namesPlayedMove: true };
      const xNext = { ...next, moves: next.moves.slice(1) };
      for (const f of readBoardAll('followUpFirst', { words: nextWords, followFirst: nff, line: xNext, ahead: true })) facts.push({ ...f, namesStudentMove: false, source: 'moveOrder', idea: 'order', weight: 64 });
    }
  }

  // THE STOP: the other side's wanted pin, kick or fork, and this is the move
  // that stops it ("h3 takes away g4"). BOTH SEATS (the Danya bench).
  push(readBoardAll('takesAway', { words }), 'prophylaxis');

  // DANGER LEVELS — a piece left attacked and a bigger one hit instead
  // (`counterThreat`, WO-STORY-MATRIX-01 P1-9), the fact Learn's door says,
  // made by the same maker so the lesson keeps Learn's rule: the student's own
  // counter-threat is credited only when its cost says it held.
  if (i.moverIsStudent !== undefined) {
    const studentWB = mine ? sideOf(i.fenBefore) : sideOf(fenAfter);
    const ct = counterThreatTeaching(i.fenBefore, i.san, studentWB, i.costCp);
    if (ct) {
      const { lane: _lane, event: _event, arrows: _arrows, evidence: _evidence, ownMoveReason: _own, ...fact } = ct;
      facts.push({ ...fact, id: `counterThreat:${facts.length}`, source: 'counterThreat', idea: 'threat', weight: 72 });
    }
  }

  // TWO PLANS ON THE BOARD (`planChoice`, WO-STORY-MATRIX-01 P1-9): after
  // their move, the engine's two best lines for the student carry different
  // plans — level ("choose the one you understand") or one clearly stronger.
  // Read off the fan after the move (the student to move), made by Learn's own
  // maker; said on their move, before the student's reply plays one of them.
  if (i.moverIsStudent === false && i.reads && i.reads.after.length >= 2) {
    const pc = planChoiceTeaching(fenAfter, i.reads.after, sideOf(fenAfter) === 'w' ? 'white' : 'black', { fenBefore: i.fenBefore, san: i.san });
    if (pc) {
      const { lane: _lane, event: _event, arrows: _arrows, evidence: _evidence, ownMoveReason: _own, ...fact } = pc;
      facts.push({ ...fact, id: `planChoice:${facts.length}`, source: 'planChoice', idea: 'plan', weight: 50 });
    }
  }

  // THE STRUCTURAL CHOICE ON THE BOARD (`linesStructure` through the one
  // registry, WO-STORY-MATRIX-01 P1-9c): after their move, the student's two
  // best lines differ in structure — one makes the imbalance, the other keeps
  // it quiet — or the line opens a bishop that looks dead today. Read off the
  // fan after the move, said on their move before the reply plays one; a
  // lesson's line is a model line, so the moves are named.
  if (i.moverIsStudent === false && i.reads && i.reads.after.length >= 1) {
    const lines = i.reads.after.map((l) => ({ moves: l.moves, evaluation: l.evaluation, mate: l.mate ?? null }));
    for (const f of readBoardAll('structureLines', { fen: fenAfter, student: sideOf(fenAfter), lines, namesMoves: true })) {
      facts.push({ ...f, source: 'structureLines', idea: readKey(f).startsWith('fighting:') ? 'plan' : 'diagonal', weight: 48 });
    }
  }

  // THE CHOICES — the moves you'd weigh here and why each falls short, each
  // its own fact with the line that proves it (`buildDeliberation`, read off
  // the fan before the move). The played move is never weighed against
  // itself, and the engine's best is never named over it: a taught line's
  // move may not be the engine's (G3), so only the rule-outs are said.
  // THE LINE PLAYED OUT rides with them: the move is the engine's own and its
  // line wins material or mates — not when the deep fact already says it.
  if (mine && i.reads && i.reads.before.length >= 2) {
    for (const f of readBoardAll('deliberation', { words, fan: i.reads.before, prev: i.prev, theirLast: i.theirLast, deep: deep !== null })) {
      if (f.kind === 'line') facts.push({ ...f, source: 'bestLine', idea: readKey(f).startsWith('mate|') ? 'mate' : 'win-material', weight: 60 });
      else facts.push({ ...f, source: 'alternatives', idea: 'choice', weight: 50 });
    }
  }
  // THE KING WALKED BY HAND (his Scotch Gambit game, 2026-11-04), through the
  // one registry: where the king goes when it must walk, the castling-by-hand
  // plan and each step, the bishop kept home to block a check, the rule of
  // thumb. A lesson shows its line, so every move is named (the full text).
  if (i.moverIsStudent !== undefined) {
    const student = mine ? sideOf(i.fenBefore) : sideOf(fenAfter);
    for (const { f, idea, weight } of !i.moveReads ? [] : kingWalkReads({ fenBefore: i.fenBefore, san: i.san, student, lines: i.reads?.before ?? null, bestUci: i.reads?.before[0]?.moves[0] ?? null })) {
      const { heldForm: _held, ...fact } = f;
      facts.push({ ...fact, namesStudentMove: false, source: 'kingWalk', idea, weight });
    }
    // THE MOVES A PLAYER WEIGHS (weighedMoves, 2026-11-05), through the one
    // registry: the natural move that fails and its line, the move of the
    // same worth and what separates them, the piece's other squares and what
    // goes wrong there. Each candidate's read is the surface's (`reads.weigh`)
    // or, where it read none of its own, the fan before the move — every line
    // of it is a read of its first move. A lesson has no student's rating in
    // hand, so the eye is the cold-start one (`DEFAULT_STUDENT_RATING`).
    // THE BOARD'S ROOT SEARCH IS A SECOND READ of the weighing fan (`secondReads`): a try's
    // price is said only where it agrees. Where the fan IS the root read, there is no second.
    const rootConfirm: readonly SecondRead[] | null = i.reads?.weigh && i.reads.before.length >= 2
      ? [{ depth: 0, lines: i.reads.before.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves })) }] : null;
    const weighReads: readonly WeighRead[] | null = i.reads?.weigh
      ?? (i.reads && i.reads.before.length >= 2 ? i.reads.before.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: l.earlier?.moves ?? null, ...(l.ownBoard ? { ownBoard: true } : {}) })) : null);
    for (const { f, weight } of !i.moveReads ? [] : weighedReads({ fenBefore: i.fenBefore, san: i.san, student, rating: DEFAULT_STUDENT_RATING, reads: weighReads, priorMove: i.theirLast,
      bestUci: i.reads?.before[0]?.moves[0] ?? null, costCp: i.costCp, namesStudentMoves: true })) {
      // A lesson shows its line, so the move is named (the full text).
      const { heldForm: _held, ...fact } = f;
      facts.push({ ...fact, namesStudentMove: false, source: 'weighed', idea: 'choice', weight });
    }
    // WHY NOT THAT MOVE (the Danya gold, 2026-12-06): the board's own reason
    // each move a player weighs here falls short — before the move, the
    // mover's other candidates (and the move played, when what it lines up on
    // is guarded); after it, the other side's tries and the answer to the one
    // that hits a piece — each with the engine's verdict on it.
    if (i.moveReads) {
      const afterReads: readonly WeighRead[] | null = i.reads && i.reads.after.length >= 2 ? i.reads.after.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: l.earlier?.moves ?? null, ...(l.ownBoard ? { ownBoard: true } : {}) })) : null;
      for (const f of [
        ...readBoardAll('whyNotMove', { fen: i.fenBefore, student, rating: DEFAULT_STUDENT_RATING, reads: withPlayedRead(weighReads, i.fenBefore, i.san, i.reads?.after[0] ?? null), played: i.san, priorMove: i.theirLast, next: null }),
        ...readBoardAll('whyNotMove', { fen: fenAfter, student, rating: DEFAULT_STUDENT_RATING, reads: afterReads, played: null, priorMove: { fenBefore: i.fenBefore, san: i.san }, next: i.line?.[0] ?? null }),
      ]) {
        facts.push({ ...f, namesStudentMove: false, source: 'weighed', idea: 'choice', weight: 52 });
      }
      // THE WAY ROUND A FORK (`forkDetour`, bot B video 6): a near-best piece
      // move whose line goes round to the line of a square that loses at once
      // to a forking pawn push. Read on the weighing fan before the move.
      for (const f of readBoardAll('forkDetour', { fen: i.fenBefore, student, reads: weighReads })) {
        facts.push({ ...f, namesStudentMove: false, source: 'weighed', idea: 'route', weight: 50 });
      }
      // THE FILE KEPT OPEN FOR THE ROOK (`fileKeptOpen`, bot B video 6).
      push(readBoardAll('fileKeptOpen', { words, reads: weighReads }), 'moveGains');
      // ACT AT ONCE (`actNow`, bot B video 6): the one active move on the board,
      // and the move played that took its backing away.
      if (i.reads) for (const f of readBoardAll('actNow', { words, student, before: i.reads.before, after: i.reads.after })) {
        const k = thoughtKey(f);
        if (k.idea in IDEA_FAMILY && Number.isFinite(k.weight)) facts.push({ ...f, source: 'refuted', idea: k.idea, weight: k.weight, restates: k.restates });
        else facts.push({ ...f, namesStudentMove: false, source: 'weighed', idea: 'eval', weight: 54 });
      }
      // WHAT A TRY LEADS TO (the Danya gold about = "try", 2026-12-06): the
      // same moves walked along their own engine line — what the try does and
      // what its line leads to, each said as "if …" on its own board.
      for (const f of [
        // The move played is read as a try of its own where it is an error
        // (half a pawn or more, `WHY_NOT_PLAYED_COST`): the line's tactic
        // against it is said (Builder C, r5, INCkZz #221 Nc3 …Bxf3 …Nxd4).
        ...readBoardAll('tryLines', { fen: i.fenBefore, student, rating: DEFAULT_STUDENT_RATING, reads: (i.costCp ?? 0) >= WHY_NOT_PLAYED_COST ? withPlayedRead(weighReads, i.fenBefore, i.san, i.reads?.after[0] ?? null, true) : weighReads, played: i.san, confirm: rootConfirm }),
        ...readBoardAll('tryLines', { fen: fenAfter, student, rating: DEFAULT_STUDENT_RATING, reads: afterReads, played: null }),
      ]) {
        facts.push({ ...f, namesStudentMove: false, source: 'weighed', idea: 'choice', weight: 48 });
      }
    } else if (i.reads) {
      // THE TRIES ON A SURFACE WITHOUT THE MOVE READS. A FORCED MATE INSIDE A
      // TRY IS SAID ON EVERY SURFACE (David 2026-12-09:
      // "an idea built from a board must be said on that board"): a surface
      // that does not walk the tries (Review) still takes the try whose line
      // ends in a mate its proof plays out (`mateProven`), and nothing else.
      const afterReads: readonly WeighRead[] | null = i.reads.after.length >= 2 ? i.reads.after.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: l.earlier?.moves ?? null, ...(l.ownBoard ? { ownBoard: true } : {}) })) : null;
      for (const f of [
        ...readBoardAll('tryLines', { fen: i.fenBefore, student, rating: DEFAULT_STUDENT_RATING, reads: weighReads, played: i.san, confirm: rootConfirm }),
        ...readBoardAll('tryLines', { fen: fenAfter, student, rating: DEFAULT_STUDENT_RATING, reads: afterReads, played: null }),
      ]) {
        const tf = { ...f, namesStudentMove: false, source: 'weighed' as const, idea: 'choice' as IdeaKind, weight: 48 };
        // Review is the deep dive: it takes every try its board computes
        // (David 2026-12-09); any other surface without the move reads, only
        // a proven mate.
        if (i.register === 'review' || mateProven(tf)) facts.push(tf);
      }
      // WHY NOT THAT MOVE, the same way: Review takes the board's own reason
      // each move a player weighs here falls short (David 2026-12-09: every
      // idea is said on its board).
      if (i.register === 'review') {
        for (const f of [
          ...readBoardAll('whyNotMove', { fen: i.fenBefore, student, rating: DEFAULT_STUDENT_RATING, reads: withPlayedRead(weighReads, i.fenBefore, i.san, i.reads?.after[0] ?? null), played: i.san, priorMove: i.theirLast, next: null }),
          ...readBoardAll('whyNotMove', { fen: fenAfter, student, rating: DEFAULT_STUDENT_RATING, reads: afterReads, played: null, priorMove: { fenBefore: i.fenBefore, san: i.san }, next: i.line?.[0] ?? null }),
        ]) {
          facts.push({ ...f, namesStudentMove: false, source: 'weighed', idea: 'choice', weight: 52 });
        }
      }
    }
    // THE TEACHING MOVES' NEW COMPUTERS (2026-11-05), through the one
    // registry: the pawn break and what it is for. Its idea is the file it
    // opens, so the briefing's own "opens the c-file" and the break are one
    // idea in the step (the break, which says what for, leads).
    const lastTo = ((): string | null => {
      if (!i.theirLast) return null;
      try { return new Chess(i.theirLast.fenBefore).move(i.theirLast.san).to; } catch { return null; }
    })();
    for (const f of readBoardAll('pawnBreak', { fenBefore: i.fenBefore, san: i.san, student, lastTo, namesStudentMoves: true })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'file', weight: 55 });
    }
    // One piece moved again while the others wait at home (S4, his "the
    // bishop has moved five times for nothing").
    for (const f of readBoardAll('pieceMovedAgain', { history: i.history, fenBefore: i.fenBefore, san: i.san, student, costCp: i.costCp })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'develop', weight: 50 });
    }
    // The early queen chased with tempo, both seats (his "the knight to c3
    // with tempo, hitting the queen"): the queen's moves against the pieces out.
    for (const f of readBoardAll('queenChased', { history: i.history, fenBefore: i.fenBefore, san: i.san, student })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'tempo', weight: 56 });
    }
    // THE SPEEDRUN READS (2026-12-05, his 24 speedrun games): the isolani's
    // rules on the board after the move, the square their move gave up (when
    // the engine's reply steps onto it), their break counted, the queen-grab
    // check, and the look-again after a run of trades.
    for (const f of readBoardAll('structureRule', { fen: fenAfter, student })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'plan', weight: 50 });
    }
    for (const f of readBoardAll('lostSquare', { fenBefore: i.fenBefore, san: i.san, student, reply: i.reads?.after[0]?.moves[0] ?? null })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'weakness', weight: 58 });
    }
    for (const f of readBoardAll('breakCount', { fenBefore: i.fenBefore, san: i.san, student })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'prevent', weight: 52 });
    }
    for (const f of readBoardAll('queenGrab', { fenBefore: i.fenBefore, san: i.san, student })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'guard', weight: 54 });
    }
    for (const f of readBoardAll('tradeRun', { history: i.history, fenBefore: i.fenBefore, san: i.san, student })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'guard', weight: 40 });
    }
    // THE CHOICE (his unit: two moves weighed, the difference said): the move
    // played against the engine's best, each line played out, and the move
    // played one move early.
    if (i.reads?.before.length) {
      for (const f of readBoardAll('lineCompare', { fenBefore: i.fenBefore, san: i.san, student, fan: i.reads.before, lineAfter: i.reads.after[0]?.moves ?? null, costCp: i.costCp })) {
        facts.push({ ...f, source: 'teachingMove', idea: 'choice', weight: 70 });
      }
      for (const f of readBoardAll('playedEarly', { fenBefore: i.fenBefore, san: i.san, student, fan: i.reads.before, costCp: i.costCp, lineAfter: i.reads.after[0]?.moves ?? null })) {
        facts.push({ ...f, source: 'teachingMove', idea: 'order', weight: 66 });
      }
    }
    // The castling the move took away, and which way the king castled
    // against their pawns (S4, his speedruns).
    for (const f of [...readBoardAll('castlingTaken', { fenBefore: i.fenBefore, san: i.san, student }), ...readBoardAll('castlingWing', { fenBefore: i.fenBefore, san: i.san, student })]) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'king-safety', weight: 55 });
    }
    // Opposite-coloured bishops settled by this move — a plan for the game.
    for (const f of readBoardAll('oppositeBishops', { fenBefore: i.fenBefore, san: i.san, student })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'plan', weight: 50 });
    }
    // Knight against bishop made by this move, and which minor is better.
    for (const f of readBoardAll('minorMatchup', { fenBefore: i.fenBefore, san: i.san, student })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'plan', weight: 50 });
    }
    // A piece in front of a passed or isolated pawn, both seats (his "a
    // blockading knight on d5"), or the blockader of a passer walking away.
    for (const f of readBoardAll('blockade', { fenBefore: i.fenBefore, san: i.san, student })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'prevent', weight: 52 });
    }
    // DEFENCE, both seats (Danya's speedruns, 2026-11-17): a pin that will
    // not hold, the queen's escapes counted, two hanging pieces one move saves.
    for (const f of readBoardAll('harmlessPin', { fenBefore: i.fenBefore, san: i.san, student, line: i.reads?.after[0]?.moves ?? [] })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'unpin', weight: 56 });
    }
    for (const f of readBoardAll('queenNet', { fenBefore: i.fenBefore, san: i.san, student })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'tactic', weight: 62 });
    }
    {
      const replies = (i.reads?.after ?? []).map((l) => ({ cp: l.evaluation, mate: l.mate ?? null, moves: l.moves }));
      // The top line's second read (the search two depths shallower): a
      // sacrifice's line is named by the one naming rule.
      const topSeconds = ((e) => (e && e.length > 0 ? [e] : []))(i.reads?.after[0]?.earlier?.moves);
      for (const f of readBoardAll('bothSaved', { fenBefore: i.fenBefore, san: i.san, student, replies })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'rescue', weight: 64 });
      }
      // The stalemate trick, both seats: the side behind leaves a capture that
      // stalemates it.
      for (const f of readBoardAll('stalemateTrick', { fenBefore: i.fenBefore, san: i.san, student })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'rescue', weight: 70 });
      }
      // The piece's journey in the game, both seats: the move that completes
      // a minor piece's reroute (f3–d2–c4).
      for (const f of readBoardAll('pieceItinerary', { fenBefore: i.fenBefore, san: i.san, student, history: i.history })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'route', weight: 56 });
      }
      // The forced finish, both seats: the move that begins a checking run to
      // mate in the moves that follow.
      for (const f of readBoardAll('forcedRun', { fenBefore: i.fenBefore, san: i.san, student, history: i.history, line: i.line, evalsAfter: null })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'mate', weight: 90 });
      }
      // What a threat is really for, both seats: the engine's decisive line
      // through the move, when its first move looks aimed at one piece and
      // the line wins another.
      {
        const uci = (() => { try { const m = new Chess(i.fenBefore).move(i.san); return m ? `${m.from}${m.to}${m.promotion ?? ''}` : null; } catch { return null; } })();
        const read = uci ? i.reads?.before.find((l) => l.moves[0] === uci) ?? null : null;
        const moverWhite = i.fenBefore.split(' ')[1] !== 'b';
        const moverCp = read ? (read.mate !== null && read.mate !== undefined ? (read.mate > 0 === moverWhite ? 100_000 : -100_000) : (moverWhite ? read.evaluation : -read.evaluation)) : null;
        const line = read && moverCp !== null && moverCp >= DECISIVE_LINE_CP ? pvLineFromUci(i.fenBefore, read.moves) : null;
        for (const f of readBoardAll('threatPurpose', { line, student })) {
          facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'threat', weight: 74 });
        }
      }
      // Why not just take? Both seats: the tempting capture the move leaves
      // alone, and why it fails.
      for (const f of readBoardAll('temptingCapture', { fenBefore: i.fenBefore, san: i.san, student, line: i.line ? [i.san, ...i.line] : null })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'win-material', weight: 62 });
      }
      // The board after the move, from the student's seat: the contested
      // piece counted, the piece guarding their king, a rook on the seventh,
      // their bad bishop, the ending reached.
      {
        const fenAfterMove = (() => { try { const c = new Chess(i.fenBefore); c.move(i.san); return c.fen(); } catch { return null; } })();
        if (fenAfterMove) {
          const onBoard = { fen: fenAfterMove, student };
          const add = (f: CoachFact, idea: IdeaKind, weight: number): void => { facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea, weight }); };
          for (const f of readBoardAll('count', onBoard)) add(f, 'win-material', 60);
          for (const f of readBoardAll('royal', onBoard)) add(f, 'pressure', 58);
          for (const f of readBoardAll('rook7', onBoard)) add(f, 'pressure', 56);
          for (const f of readBoardAll('badBishop', onBoard)) add(f, 'weakness', 52);
          for (const f of readBoardAll('endgamePhase', onBoard)) add(f, 'plan', 50);
          for (const f of readBoardAll('kingInCentre', onBoard)) add(f, 'pressure', 62);
          for (const f of readBoardAll('trappedPiece', { ...onBoard, lineUci: i.line ? sansToUci(fenAfterMove, i.line) : [] })) add(f, 'win-material', 80);
          for (const f of readBoardAll('worstPiece', { ...onBoard, movedTo: (() => { try { return new Chess(i.fenBefore).move(i.san).to; } catch { return null; } })() })) add(f, 'route', 48);
          for (const f of readBoardAll('passerPush', { ...onBoard, pushed: (() => { try { const m = new Chess(i.fenBefore).move(i.san); return m.piece === 'p' ? m.to : null; } catch { return null; } })() })) add(f, 'passed-pawn', 58);
          for (const f of readBoardAll('minority', onBoard)) add(f, 'plan', 52);
          for (const f of readBoardAll('colourComplex', onBoard)) add(f, 'weakness', 50);
          for (const f of readBoardAll('raceOfPlans', { ...onBoard, register: i.register })) add(f, 'plan', 60);
          // The threat computers (rebuilt 2026-11-27), both seats: a discovered
          // attack that wins against every reply, and the one move that holds
          // against the threat the side to move now faces. A move of the
          // student's still to play is named only where the surface may.
          for (const f of readBoardAll('discoveredAttack', { ...onBoard, namesMoves: i.namesPlayedMove })) add(f, 'tactic', 82);
          for (const f of readBoardAll('answeringMove', { ...onBoard, namesMoves: i.namesPlayedMove })) add(f, 'rescue', 78);
        }
      }
      // What the move now threatens, with the move that carries it out.
      for (const f of readBoardAll('ownThreat', { fenBefore: i.fenBefore, san: i.san, student, namesMoves: i.namesPlayedMove })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'threat', weight: 72 });
      }
      // What they had if the student had passed, and that the move stopped it
      // — the reason a sound defensive move was sound (ONE COACH, UNLOCKED:
      // every surface reads it; the decider says whether it speaks). Not on a
      // taught line: a lesson's line is a model line, so the threat it answers
      // is the lesson beat's own (the registry says so too).
      for (const f of i.unpricedCredit === 'taught-line' ? [] : readBoardAll('passThreat', { fenBefore: i.fenBefore, san: i.san, student })) {
        facts.push({ ...f, source: 'teachingMove', idea: 'prevent', weight: 60 });
      }
      // What their move cost them, for the student to use.
      for (const f of readBoardAll('theirCost', { fenBefore: i.fenBefore, san: i.san, student })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'weakness', weight: 58 });
      }
      // What the move was for: the threat of the other side's it stopped (with
      // whether that threat can be played anyway), and the fork trick it
      // sidestepped, both seats.
      if (i.theirLast) {
        const fenAfterThis = (() => { try { const c = new Chess(i.fenBefore); c.move(i.san); return c.fen(); } catch { return null; } })();
        const other: Color = student === 'w' ? 'b' : 'w';
        const mover: Color = new Chess(i.fenBefore).turn();
        const threatOwner = mover === student ? other : student;
        for (const f of readBoardAll('threatStopped', { studentFenBefore: i.theirLast.fenBefore, studentFenAfter: i.fenBefore, reply: i.san, student: threatOwner })) {
          facts.push({ ...f, seat: mover === student ? 'student' : 'opponent', namesStudentMove: false, source: 'teachingMove', idea: 'prevent', weight: 60 });
        }
        if (fenAfterThis && i.reads?.after.length) {
          for (const f of readBoardAll('playItAnyway', { studentFenBefore: i.theirLast.fenBefore, studentFenAfter: i.fenBefore, reply: i.san, fenNow: fenAfterThis, lines: i.reads.after, student: threatOwner })) {
            facts.push({ ...f, source: 'teachingMove', idea: 'threat', weight: 62 });
          }
        }
      }
      for (const f of readBoardAll('trickSidestepped', { fenBefore: i.fenBefore, san: i.san, student })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'prevent', weight: 58 });
      }
      // What each side keeps doing, through this move, and the attacking
      // structure the board offers the student.
      {
        const game = [...i.history, i.san];
        for (const f of readBoardAll('theirHabit', { history: game, student, sound: i.soundPlies })) facts.push({ ...f, source: 'teachingMove', idea: 'plan', weight: 54 });
        for (const f of readBoardAll('yourHabit', { history: game, student, sound: i.soundPlies, lines: i.reads?.after.length ? i.reads.after.map((l) => ({ evaluation: l.evaluation, mate: l.mate ?? null, moves: l.moves })) : null })) facts.push({ ...f, source: 'teachingMove', idea: 'plan', weight: 54 });
        for (const f of readBoardAll('knownAttack', { fen: i.fenBefore, student, studentCp: null, lines: i.reads?.before.length ? i.reads.before.map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null })) : null })) facts.push({ ...f, source: 'teachingMove', idea: 'attack-king', weight: 64 });
      }
      // Reading their move: what it threatens quietly, needs, lifted, wrongly
      // expected or handed the student, off the engine's lines after it.
      if (new Chess(i.fenBefore).turn() !== student) {
        const readCtx = { fenBefore: i.fenBefore, san: i.san, student, lines: i.reads?.after ?? [], prev: i.theirLast, flagged: null };
        for (const f of readBoardAll('theirRead', readCtx)) facts.push({ ...f, source: 'teachingMove', idea: 'threat', weight: 62 });
        for (const f of readBoardAll('theirPreventTest', readCtx)) facts.push({ ...f, source: 'teachingMove', idea: 'threat', weight: 60 });
        for (const f of readBoardAll('theirTrigger', readCtx)) facts.push({ ...f, source: 'teachingMove', idea: 'threat', weight: 60 });
      }
      // The quiet move played at the right moment, and the bluff of theirs
      // that wins nothing.
      for (const f of readBoardAll('timing', { fenBefore: i.fenBefore, san: i.san, history: i.history, student })) facts.push({ ...f, source: 'teachingMove', idea: 'tempo', weight: 56 });
      for (const f of readBoardAll('bluff', { fenBefore: i.fenBefore, san: i.san, reply: null, student })) facts.push({ ...f, source: 'teachingMove', idea: 'threat', weight: 56 });
      {
        const bestUci = i.reads?.before[0]?.moves[0] ?? null;
        const bestSan = bestUci ? (() => { try { return new Chess(i.fenBefore).move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] }).san; } catch { return null; } })() : null;
        if (bestSan && new Chess(i.fenBefore).turn() === student) for (const f of readBoardAll('contrast', { fenBefore: i.fenBefore, san: i.san, bestSan, student, costCp: i.costCp, unpricedCredit: i.unpricedCredit })) facts.push({ ...f, source: 'teachingMove', idea: 'plan', weight: 54 });
      }
      // The fortress, both seats: a piece down and a draw the board explains,
      // read off the engine's lines after the move.
      for (const f of readBoardAll('fortress', { fenBefore: i.fenBefore, san: i.san, student, replies })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'eval', weight: 60 });
      }
      // ENDGAME TECHNIQUE, both seats (WO-DANYA-READS-01 #5): the opposition a
      // king move takes, the zugzwang a move makes (the engine's read with the
      // null-move read after it, or the bounded count in a pawn ending), the
      // named ending reached or its step taken, the pawn race counted and
      // played out, and the piece a promotion makes.
      const afterLine = i.reads?.after[0] ?? null;
      const afterCp = afterLine ? (afterLine.mate ? seatCp(afterLine, 'w') : afterLine.evaluation) : null;
      for (const f of readBoardAll('oppositionRead', { fenBefore: i.fenBefore, san: i.san, student, afterCp })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'king-activity', weight: 66 });
      }
      for (const f of readBoardAll('zugzwangRead', { fenBefore: i.fenBefore, san: i.san, student, after: i.reads?.after ?? null, passAfter: i.reads?.passAfter ?? null })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'tempo', weight: 70 });
      }
      for (const f of readBoardAll('theoreticalEnding', { fenBefore: i.fenBefore, san: i.san, student, afterCp })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'plan', weight: 64 });
      }
      for (const f of readBoardAll('raceCount', { fenBefore: i.fenBefore, san: i.san, student })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'passed-pawn', weight: 64 });
      }
      for (const f of readBoardAll('promotionChoice', { fenBefore: i.fenBefore, san: i.san, student, before: i.reads?.before ?? null })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'promote', weight: 72 });
      }
      // Checks that come back to the same board (a perpetual) and the
      // discovered-check see-saw (a windmill), both seats.
      for (const f of readBoardAll('perpetualCheck', { fenBefore: i.fenBefore, san: i.san, student, replies, tries: (i.reads?.before ?? []).map((l) => ({ cp: l.evaluation, mate: l.mate ?? null, moves: l.moves })) })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'tactic', weight: 66 });
      }
      for (const f of readBoardAll('windmill', { fenBefore: i.fenBefore, san: i.san, student })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'tactic', weight: 68 });
      }
      // THE KINGS (WO-DANYA-READS-01 group 1), both seats: the king the move
      // leaves outnumbered, a back rank one piece now holds, a discovered
      // check loaded, and a sacrifice at the king with the line that proves it.
      for (const f of readBoardAll('kingSiege', { fenBefore: i.fenBefore, san: i.san, student, replies })) {
        // The harmless attack is the answer to a kick (the piece steps to a
        // safe square): a rescue, not an attack on the king.
        const k0 = f.claims[0] ?? '';
        const idea: IdeaKind = k0.startsWith('harmless-attack:') ? 'rescue' : k0.startsWith('fork-defused:') ? 'prevent' : k0.startsWith('kick-fork:') ? 'tactic' : k0.startsWith('file-locked:') ? 'file' : 'attack-king';
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea, weight: 64 });
      }
      for (const f of readBoardAll('backRankWeakness', { fenBefore: i.fenBefore, san: i.san, student })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'king-safety', weight: 66 });
      }
      for (const f of readBoardAll('loadedDiscovery', { fenBefore: i.fenBefore, san: i.san, student })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'tactic', weight: 66 });
      }
      for (const f of readBoardAll('kingSacrifice', { fenBefore: i.fenBefore, san: i.san, student, replies, seconds: topSeconds })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'attack-king', weight: 70 });
      }
      // The hidden combination (group 8), both seats: material given away from
      // the king, and the forced line that wins it back with interest or mates.
      for (const f of readBoardAll('deepCombination', { fenBefore: i.fenBefore, san: i.san, student, replies, seconds: topSeconds })) {
        const mate = !!(f.stakes && 'mate' in f.stakes && f.stakes.mate);
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: mate ? 'mate' : 'win-material', weight: 70 });
      }
    }
    // THE FLEXIBLE MOVE, both seats (the option principle): of moves as good
    // as each other, the one that keeps the important moves open — the read
    // per candidate the weighing reads (`weighReads`).
    for (const f of readBoardAll('flexibleMove', { fenBefore: i.fenBefore, san: i.san, student, reads: weighReads })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'order', weight: 52 });
    }
    // THE EXCHANGE SACRIFICE, both seats (Danya's "give up the rook, because
    // in return you get a monster"): the rook given on purpose, the engine's
    // read per candidate vouching, and what it buys.
    for (const f of readBoardAll('exchangeSacrifice', { fenBefore: i.fenBefore, san: i.san, student, reads: weighReads })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: exchangeSacIdea(f.claims[0] ?? ''), weight: 62 });
    }
    // THE PAWN MAJORITY, both seats (Danya's "White gets a queenside majority,
    // you get a kingside majority"): made, crippled, given up or set moving —
    // a recapture read against the board before their move began the trade.
    for (const f of readBoardAll('pawnMajority', { fenBefore: i.fenBefore, san: i.san, student, prior: i.theirLast })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: majorityIdea(f.claims[0] ?? ''), weight: 50 });
    }
    // THE DANYA HAVE-CHECK COMPUTERS (2026-11-19), through the one registry.
    // The board after the move, both seats: who owns the centre with pawns,
    // a central duo against a deformed centre, a bent structure that does not
    // matter, checks that all give the piece away, the kings' race.
    {
      const after = afterSan(i.fenBefore, i.san);
      const top = i.reads?.after[0] ?? null;
      if (after) {
        const board: Array<{ f: CoachFact; idea: IdeaKind; weight: number }> = [
          ...readBoardAll('pawnCentre', { fen: after, student }).map((f) => ({ f, idea: 'center' as IdeaKind, weight: 46 })),
          ...readBoardAll('centreDuo', { fen: after, student }).map((f) => ({ f, idea: 'center' as IdeaKind, weight: 48 })),
          ...readBoardAll('harmlessWeakPawns', { fen: after, student, best: top ? { cp: top.evaluation, mate: top.mate ?? null } : null }).map((f) => ({ f, idea: 'weakness' as IdeaKind, weight: 46 })),
          ...readBoardAll('noSafeChecks', { fen: after, student, best: top ? { cp: top.evaluation, mate: top.mate ?? null } : null }).map((f) => ({ f, idea: 'check' as IdeaKind, weight: 58 })),
          ...readBoardAll('kingRace', { fen: after, student }).map((f) => ({ f, idea: 'king-activity' as IdeaKind, weight: 62 })),
          ...readBoardAll('inaccessibleHole', { fenBefore: i.fenBefore, san: i.san, student }).map((f) => ({ f, idea: 'weakness' as IdeaKind, weight: 50 })),
          ...readBoardAll('habitCues', { fenBefore: i.fenBefore, san: i.san, student, costCp: i.costCp ?? null,
            bestSan: ((): string | null => { const u = i.reads?.before[0]?.moves[0]; if (!u) return null; try { return new Chess(i.fenBefore).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san; } catch { return null; } })(),
            afterBest: top ? { mate: top.mate ?? null, moves: top.moves } : null }).map((f) => ({ f, idea: 'weakness' as const, weight: 50 })),
        ];
        // Both seats (each worded from the student's seat): the box shrunk,
        // the check that makes the promotion come with check, the lever with
        // no pieces near it, the tension released too early — and, on the
        // board after the move, a tension capture the engine wants left alone.
        board.push(
          ...readBoardAll('kingBox', { fenBefore: i.fenBefore, san: i.san, student, namesPlayedMove: i.namesPlayedMove }).map((f) => ({ f, idea: 'king-activity' as IdeaKind, weight: 56 })),
          ...readBoardAll('promotionWithCheck', { fenBefore: i.fenBefore, san: i.san, reply: i.line?.[0] ?? null, student, namesPlayedMove: i.namesPlayedMove }).map((f) => ({ f, idea: 'promote' as IdeaKind, weight: 66 })),
          ...readBoardAll('wingWithoutPieces', { fenBefore: i.fenBefore, san: i.san, student }).map((f) => ({ f, idea: 'plan' as IdeaKind, weight: 52 })),
          // Builder 5 (Danya gold): the pin the move made and its strained
          // jobs, the pin that comes once a kicked piece moves, the dead wing.
          ...readBoardAll('pinStrain', { fenBefore: i.fenBefore, san: i.san, student }).map((f) => ({ f, idea: 'pressure' as IdeaKind, weight: 58 })),
          ...readBoardAll('pinComing', { fenBefore: i.fenBefore, san: i.san, student, namesMoves: i.namesPlayedMove }).map((f) => ({ f, idea: 'threat' as IdeaKind, weight: 56 })),
          ...readBoardAll('deadWing', { fenBefore: i.fenBefore, san: i.san, student }).map((f) => ({ f, idea: 'plan' as IdeaKind, weight: 50 })),
          // Builder A (Danya gold, games 6–10): the lesson the board's state teaches.
          ...readBoardAll('situationLesson', { fenBefore: i.fenBefore, san: i.san, student, history: i.history, lines: i.reads?.after.length ? i.reads.after.map((l) => ({ evaluation: l.evaluation, mate: l.mate ?? null, moves: l.moves })) : null }).map((f) => ({ f, idea: situationIdea(f.claims), weight: 54 })),
        );
        {
          const lines = (i.reads?.before ?? []).map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null }));
          const mover = sideOf(i.fenBefore);
          const playedCp = i.reads?.after[0] ? i.reads.after[0].evaluation * (mover === 'w' ? 1 : -1) : null;
          if (lines.length) board.push(...readBoardAll('tensionReleased', { fenBefore: i.fenBefore, san: i.san, lines, playedCp: i.reads?.after[0]?.mate == null ? playedCp : null, reply: i.line?.[0] ?? null, student }).map((f) => ({ f, idea: 'trade' as IdeaKind, weight: 60 })));
        }
        // The tension to keep is read on the board the STUDENT moves on next
        // (after their move): on the opponent's turn the release read says it
        // when they take, so the prediction would only say it twice.
        // THE OPEN FILE FOR LATER (6si_sctYAS0#121): on the board the student
        // moves on next, an open file their back-rank rook reaches once its own
        // home minor steps off. The standing read keeps every other observation
        // for an asked question; this one is a plan for the moves to come.
        if (!mine) board.push(...readBoardAll('positionRead', { fen: after, student }).filter((f) => f.claims.some((c) => /^student-file-[a-h]-later$/.test(c))).map((f) => ({ f, idea: 'file' as IdeaKind, weight: 52 })));
        if (!mine && i.reads?.after.length) {
          const lines = i.reads.after.map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null }));
          board.push(...readBoardAll('tensionKept', { fen: after, lines, student }).map((f) => ({ f, idea: 'trade' as IdeaKind, weight: 54 })));
        }
        for (const { f, idea, weight } of board) facts.push({ ...f, namesStudentMove: f.computer === 'tensionKept' && f.seat === 'student', source: 'teachingMove', idea, weight });
        // THE DANYA HAVE-CHECK COMPUTERS, BATCH 2 (2026-11-19), on the board
        // after the move with the engine's lines there, both seats: the strike
        // that has to come now, a misplaced queen, their worst piece, a king in
        // the open, the two kings compared, the zugzwang that is theirs only if
        // they move, the lever to a passer, the two armies, the verdict on a
        // board with nothing to force, the defender in time, the equal move that
        // asks questions. A read that names the side to move's next move keeps
        // its own `namesStudentMove`, so Learn holds the student's.
        {
          const lines = (i.reads?.after ?? []).map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null }));
          const batch: Array<{ f: CoachFact; idea: IdeaKind; weight: number }> = [
            ...readBoardAll('zugzwangIfPassed', { fen: after, student }).map((f) => ({ f, idea: 'king-activity' as IdeaKind, weight: 64 })),
            // The endgame board reads: key squares, the shoulder or the rook's
            // wall, two connected passers a lone piece cannot stop.
            ...readBoardAll('keySquareRead', { fen: after, student }).map((f) => ({ f, idea: 'king-activity' as IdeaKind, weight: 64 })),
            // A pawn ending the exact solver proves drawn, and why it holds.
            ...readBoardAll('kpDrawRead', { fen: after, student }).map((f) => ({ f, idea: 'king-activity' as IdeaKind, weight: 64 })),
            // A pawn ending the exact solver proves won, and the shape that wins it.
            ...readBoardAll('wonEndingRead', { fen: after, student }).map((f) => ({ f, idea: 'passed-pawn' as IdeaKind, weight: 64 })),
            ...readBoardAll('shoulderRead', { fen: after, student }).map((f) => ({ f, idea: 'king-activity' as IdeaKind, weight: 60 })),
            ...readBoardAll('connectedPassers', { fen: after, student }).map((f) => ({ f, idea: 'passed-pawn' as IdeaKind, weight: 66 })),
            ...readBoardAll('theirWorstPiece', { fen: after, student, bestLine: lines[0]?.moves ?? null }).map((f) => ({ f, idea: 'weakness' as IdeaKind, weight: 48 })),
            ...readBoardAll('seventhRankMate', { fen: after, lines: lines.length ? lines : null, student }).map((f) => ({ f, idea: 'attack-king' as IdeaKind, weight: 56 })),
            // Batch 3: no queens and still a mate (made or threatened).
            ...readBoardAll('queenlessMate', { fen: after, student }).map((f) => ({ f, idea: 'mate' as IdeaKind, weight: 66 })),
            // The king with no square and a mate there; the weak pawn that falls, frozen.
            ...readBoardAll('matingNet', { fen: after, student }).map((f) => ({ f, idea: 'mate' as IdeaKind, weight: 66 })),
            // The guard pulled off its job, both seats, proven against every answer.
            ...readBoardAll('deflection', { fen: after, student, namesMoves: true }).map((f) => ({ f, idea: 'tactic' as IdeaKind, weight: 64 })),
            // Every check leaving the king one square: the mating-square census.
            ...readBoardAll('checkCensus', { fen: after, lines: lines.length ? lines : null, student }).map((f) => ({ f, idea: 'attack-king' as IdeaKind, weight: 58 })),
            ...readBoardAll('frozenTarget', { fen: after, student, bestUci: lines[0]?.moves ?? [], studentCp: lines[0] && lines[0].mate === null ? (student === 'w' ? lines[0].cp : -lines[0].cp) : null }).map((f) => ({ f, idea: 'weakness' as IdeaKind, weight: 52 })),
            // The siege as the board stands, both kings (the one fact set reads it too).
            ...readBoardAll('kingSiegeNow', { fen: after, student, studentCp: lines[0] && lines[0].mate === null ? (student === 'w' ? lines[0].cp : -lines[0].cp) : null }).map((f) => ({ f, idea: 'attack-king' as IdeaKind, weight: 58 })),
          ];
          // The tactic in each try the mover weighs, and inside the top tries'
          // lines: read on the board before the move, so they need no read of
          // the board after it.
          batch.push(
            // The shots inside the top tries' lines (`reads.inner`): a board
            // one or two plies in, with the candidates weighed there.
            ...(i.reads?.inner ?? []).flatMap((x) => {
              const pathSans = markedPathSans(i.fenBefore, x.path);
              if (!pathSans) return [];
              const c = new Chess(i.fenBefore);
              for (const u of x.path) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
              const ls = x.reads.map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null }));
              const side = c.turn() === 'w' ? 1 : -1;
              const best = [...ls].sort((a, b) => side * ((b.mate != null ? Math.sign(b.mate) * 1e5 : b.cp ?? 0) - (a.mate != null ? Math.sign(a.mate) * 1e5 : a.cp ?? 0)));
              return readBoardAll('lineTactics', { fen: c.fen(), prior: null, priorLines: null, lines: best, tries: ls, student, triesOnly: true, pathSans }).map((f) => ({ f, idea: 'tactic' as IdeaKind, weight: 58 }));
            }),
            ...(i.reads?.weigh?.length && i.reads.before.length ? readBoardAll('lineTactics', { fen: i.fenBefore, prior: null, priorLines: null, lines: i.reads.before.map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null })), tries: i.reads.weigh.map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null })), student, triesOnly: true }).map((f) => ({ f, idea: 'tactic' as IdeaKind, weight: 60 })) : []),
          );
          if (lines.length) batch.push(
            // What the engine's LINE ends in, when its point is neither
            // material nor mate: a net round a king, or a siege the line
            // itself produces (`lineEnds`). The board readers above answer
            // the board in front of the student; this one answers the line.
            ...readBoardAll('lineEndRead', { fen: after, student, bestUci: lines[0]?.moves ?? [], studentCp: lines[0] && lines[0].mate === null ? (student === 'w' ? lines[0].cp : -lines[0].cp) : null }).map((f) => ({ f, idea: 'attack-king' as IdeaKind, weight: 58 })),
            ...readBoardAll('urgentStrike', { fen: after, lines, student }).map((f) => ({ f, idea: 'tempo' as IdeaKind, weight: 64 })),
            ...readBoardAll('misplacedQueen', { fen: after, lines, student }).map((f) => ({ f, idea: 'route' as IdeaKind, weight: 52 })),
            ...readBoardAll('kingInOpen', { fen: after, lines, student }).map((f) => ({ f, idea: 'attack-king' as IdeaKind, weight: 58 })),
            ...readBoardAll('kingActivityGap', { fen: after, lines, student }).map((f) => ({ f, idea: 'king-activity' as IdeaKind, weight: 56 })),
            ...readBoardAll('leverPasser', { fen: after, lines, student }).map((f) => ({ f, idea: 'passed-pawn' as IdeaKind, weight: 58 })),
            ...readBoardAll('coordinationGap', { fen: after, lines, student }).map((f) => ({ f, idea: 'plan' as IdeaKind, weight: 46 })),
            ...readBoardAll('endgameVerdict', { fen: after, lines, student, passLines: i.reads?.passAfter?.length ? i.reads.passAfter.map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null })) : null }).map((f) => ({ f, idea: 'plan' as IdeaKind, weight: 50 })),
            ...readBoardAll('defenderInTime', { fen: after, lines, student }).map((f) => ({ f, idea: 'route' as IdeaKind, weight: 50 })),
            ...readBoardAll('tactify', { fen: after, lines, student }).map((f) => ({ f, idea: 'choice' as IdeaKind, weight: 48 })),
            ...readBoardAll('pieceTempo', { fen: after, lines, student }).map((f) => ({ f, idea: 'tempo' as IdeaKind, weight: 46 })),
            // Batch 3 (2026-11-19): the second front, the rook that guards
            // sideways, a square for a piece, the cramped side's trade, the
            // queen-and-knight net, the piece out of its own king's way, the
            // mate threat that wins material.
            ...readBoardAll('secondFront', { fen: after, lines, student }).map((f) => ({ f, idea: 'plan' as IdeaKind, weight: 52 })),
            // The plan read off the structure (transcript gold 2026-12-06):
            // the chain lever, the pawn guard, the pawn deep in your half,
            // the fianchetto attack, the slow storm, the majority, the rooks
            // to the centre, development next, the swing to the king, and
            // what this move changed (a king going long, a pawn freed, a new
            // target). Both seats; the engine's lines veto and order.
            ...readBoardAll('planIdeas', { fen: after, ownBefore: ownBeforeOf([...i.history, i.san]), prior: { fenBefore: i.fenBefore, san: i.san }, lines, priorLines: (i.reads?.before ?? []).map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null })), student }).map((f) => ({ f, idea: planIdeaKind(f.claims[0] ?? ''), weight: 50 })),
            // The decision in front of the mover (his "then White can regain
            // the pawn", "if …Na5, the bishop drops to d3"): the plan kinds
            // read off the mover's own lines on the board before the move,
            // a claim the board after already says left to it.
            ...((): Array<{ f: CoachFact; idea: IdeaKind; weight: number }> => {
              const before = i.reads?.before ?? [];
              if (!before.length) return [];
              return readBoardAll('planIdeas', { fen: i.fenBefore, ownBefore: null, prior: null, lines: before.map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null })), student, decisionFor: i.san })
                .map((f) => ({ f, idea: planIdeaKind(f.claims[0] ?? ''), weight: 50 }));
            })(),
            // The tactic in the line (transcript gold, tactic-found/missed):
            // the shot the move lands, the one the board's best line holds or
            // the move walked into, the one the mover's best move had, the
            // tries it punishes ("if …"), a standing pin a cheaper unit hits,
            // and the pawn defence whose take-back drops a piece.
            ...readBoardAll('lineTactics', { fen: after, prior: { fenBefore: i.fenBefore, san: i.san }, priorLines: i.reads?.before.length ? i.reads.before.map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null })) : null, lines, tries: null, student, passLines: i.reads?.passBefore?.length ? i.reads.passBefore.map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null })) : null }).map((f) => ({ f, idea: 'tactic' as IdeaKind, weight: 62 })),
            // The tactic in each try the mover weighs on the board before the
            // move (`reads.weigh`, the candidates' own lines): "if …Nd6, Bb5
            // pins it", said with "if".
            ...readBoardAll('lateralRookDefence', { fen: after, lines, student }).map((f) => ({ f, idea: 'guard' as IdeaKind, weight: 48 })),
            ...readBoardAll('squareForPiece', { fen: after, lines, student }).map((f) => ({ f, idea: 'weakness' as IdeaKind, weight: 50 })),
            ...readBoardAll('tradeRelievesCramp', { fen: after, lines, student }).map((f) => ({ f, idea: 'trade' as IdeaKind, weight: 48 })),
            ...readBoardAll('queenKnightNet', { fen: after, lines, student }).map((f) => ({ f, idea: 'attack-king' as IdeaKind, weight: 60 })),
            ...readBoardAll('selfBlock', { fen: after, lines, student }).map((f) => ({ f, idea: 'king-activity' as IdeaKind, weight: 60 })),
            ...readBoardAll('mateThreatLever', { fen: after, lines, student }).map((f) => ({ f, idea: 'mate' as IdeaKind, weight: 62 })),
            // The attack questions (`attackReads`): which piece leads, and the
            // defender too far to arrive before the mate.
            ...readBoardAll('attackLeader', { fen: after, lines, student, namesMoves: true }).map((f) => ({ f, idea: 'attack-king' as IdeaKind, weight: 58 })),
            ...readBoardAll('defenderArrival', { fen: after, lines, student }).map((f) => ({ f, idea: 'mate' as IdeaKind, weight: 62 })),
          );
          for (const { f, idea, weight } of batch) facts.push({ ...f, source: 'teachingMove', idea, weight });
        }
      }
    }
    // Getting into their camp, both seats (Danya's speedruns): a piece gets in
    // and hits what they cannot keep, the rooks on the seventh, a rook lift or
    // swing, the rooks connected — or still cut off on move 12.
    for (const f of readBoardAll('intoTheirCamp', { fenBefore: i.fenBefore, san: i.san, student })) {
      // Getting in and hitting what they cannot keep weighs like a move's job;
      // the rooks seeing each other is a development note, below the move's
      // own reason (decision baseline: it led Bxg5, which wins the queen).
      const idea = campIdea(f.claims[0] ?? '');
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea, weight: idea === 'develop' ? 40 : 50 });
    }
    // What the pawn move did to the lines through its squares, the piece at a
    // chain's base, the pawn guard pinned to its king (S4 pawns).
    for (const f of [...readBoardAll('pawnCutsGuard', { fenBefore: i.fenBefore, san: i.san, student }), ...readBoardAll('pinnedPawnGuard', { fenBefore: i.fenBefore, san: i.san, student })]) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'tactic', weight: 60 });
    }
    for (const f of readBoardAll('chainBase', { fenBefore: i.fenBefore, san: i.san, student })) {
      // A hit on their base wins it (staked); a guard of your own carries a
      // NoStakes marker, which is an object — truthiness cannot tell them apart.
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: isStaked(f.stakes) ? 'pressure' : 'guard', weight: 50 });
    }
    // THE S4 KING GROUP's move reads (Danya's speedruns): the queen hunted or
    // saved, the second attacker that makes the count, the piece put out of
    // reach, the piece poisoned by a mate (every mate is read with the mate,
    // above). Each is the
    // move's own job, so it leads the same idea the job and the fundamentals
    // say more plainly ("attacks their queen", "joins your bishop", "the a4
    // outpost").
    const moveReads: Array<{ f: CoachFact; idea: IdeaKind; weight: number }> = [
      // A queen with nowhere to run is a tactic: it says more than the bare hit.
      ...readBoardAll('queenHunt', { fenBefore: i.fenBefore, san: i.san, student, line: i.reads?.after[0]?.moves ?? null }).map((f) => ({ f, idea: 'tactic' as IdeaKind, weight: 74 })),
      // The count wins material (or mates): more than the job's bare "joins".
      ...readBoardAll('secondAttacker', { fenBefore: i.fenBefore, san: i.san, student }).map((f) => ({ f, idea: (readKey(f).endsWith(':mate') ? 'mate' : 'win-material') as IdeaKind, weight: 72 })),
      // Out of an attack it is the piece's rescue said with more; else its square.
      ...readBoardAll('outOfReach', { fenBefore: i.fenBefore, san: i.san, student, altUcis: (i.reads?.before ?? []).map((l) => l.moves[0] ?? '') }).map((f) => ({ f, idea: (readKey(f).endsWith(':rescue') ? 'rescue' : 'outpost') as IdeaKind, weight: 86 })),
      ...readBoardAll('poisonedPiece', { fenBefore: i.fenBefore, san: i.san, student, fan: i.reads?.everyAfter ?? null }).map((f) => ({ f, idea: (f.stakes && 'mate' in f.stakes && f.stakes.mate ? 'mate' : 'win-material') as IdeaKind, weight: 80 })),
    ];
    for (const { f, idea, weight } of moveReads) facts.push({ ...f, namesStudentMove: false, source: 'boardRead', idea, weight });
    // DANYA'S METHOD POINTS (S4, 2026-11-17), through the one registry: the
    // check the move cleared and then gave ("…Ne4 opens the queen's d8–h4
    // diagonal, so …Qh4+ comes next"), the capture with check taken first
    // ("first take the rook with check, then collect the other one"), and a
    // pawn on its knight's natural square ("…c6 takes away the b8 knight's
    // square"). A lesson shows its line, so its moves are named.
    for (const f of readBoardAll('opensCheck', { fenBefore: i.fenBefore, san: i.san, line: i.line, student, tense: i.tense })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'check', weight: 58, altFen: i.fenBefore });
    }
    for (const f of readBoardAll('captureOrder', { fenBefore: i.fenBefore, san: i.san, line: i.line, reads: i.reads?.before ?? [], student, tense: i.tense })) {
      facts.push({ ...f, namesStudentMove: false, source: 'moveOrder', idea: 'order', weight: 70, altFen: i.fenBefore });
    }
    // The move's cost from one search, or — where the surface has none (an
    // asked question) — off the reads around it: the best before against the
    // read after, the mover's view (no mate read: no number).
    const bestBefore = i.reads?.before[0];
    const readCost = bestBefore && after0r && bestBefore.mate == null && after0r.mate == null
      ? Math.max(0, seatCp(bestBefore, moverOfMove) - seatCp(after0r, moverOfMove)) : null;
    // Pressure on their target, both seats (his "doubling rooks is always a
    // good way to begin", Alekhine's gun): the pawn no pawn can guard, the
    // count, and the siege the engine's line builds on its file.
    for (const f of readBoardAll('targetPressure', { fenBefore: i.fenBefore, san: i.san, student, lineAfter: i.reads?.after[0]?.moves ?? [], costCp: i.costCp ?? readCost })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'pressure', weight: 54 });
    }
    // The pawn break and when it is due, both seats (his "first the queen to
    // c1, then b4-b5", "a4 stops …b5 for good"): the move that gets a break
    // ready, and the move that takes theirs away.
    for (const f of readBoardAll('breakPrep', { fenBefore: i.fenBefore, san: i.san, student, lineAfter: i.reads?.after[0]?.moves ?? [], costCp: i.costCp ?? readCost })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'prepare', weight: 54 });
    }
    for (const f of readBoardAll('breakStopped', { fenBefore: i.fenBefore, san: i.san, student, costCp: i.costCp ?? readCost })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'prevent', weight: 56 });
    }
    for (const f of readBoardAll('knightSquareTaken', { fenBefore: i.fenBefore, san: i.san, student, costCp: i.costCp ?? readCost })) {
      facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'develop', weight: 46, altFen: i.fenBefore });
    }
    // THE PLAN'S NEXT STEPS and COMPENSATION (2026-11-12, the writers' "Bd3
    // and Qc2, both aimed at h7" and "a pawn down but slightly better"), off
    // the lesson's read after the move. A lesson shows its line: every move
    // named.
    // THE ONE PLAN OF THE BOARD the move starts (`planOfTheBoard`): read on
    // the board before it, off the engine's best line there, only when the
    // move is shown, not played, and is that line's first move — the plan is
    // said as the board's, so a move already played (or another move) is
    // not its first step. It is said with the step of Danya's flow that led
    // to it, and it IS the line's plan: the steps read after the move are
    // the same line, so they are said only when the board's plan is not.
    const bestHere = i.reads?.before[0];
    // Review reads it too with the WHEN rules lifted (Danya build2-A,
    // -FRuDd #48: he names the board's plan — "the f4 break is what all this
    // prepares" — on moves Review walks in the past tense; the board's plan
    // was held to the lesson's shown move and Review never read it).
    const boardPlan = (i.tense === 'now' || rawFiring()) && bestHere?.moves[0] && bestHere.moves[0].slice(0, 4) === `${from}${to}`
      ? readBoardAll('planOfTheBoard', { fen: i.fenBefore, lines: i.reads?.before ?? [], student, namesMoves: true })
      : [];
    for (const f of boardPlan) facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'plan', weight: 53 });
    const after0 = i.reads?.after[0];
    if (boardPlan.length === 0 && after0?.moves.length) {
      for (const f of readBoardAll('planSteps', { fenAfter, line: after0.moves, student, played: playedUci(i.fenBefore, i.san) })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'plan', weight: 52 });
      }
    }
    let standingSaid = false;
    // A GAMBIT (fix 4, 2026-11-13): what the move gives, what comes back along
    // the line that takes it, and the engine's verdict, said apart ("offers a
    // pawn: if they play dxc3 and you answer Nxc3, you're a piece ahead in
    // development. The engine calls it about level"). It is the standing for
    // this move, so compensation does not say it again.
    if (i.reads && i.reads.after.length > 0) {
      const g = readBoard('gambitOffer', { words, after: i.reads.after, student, costCp: costOrMate });
      if (g) {
        // ONE GIFT, SAID ONCE: the opening's own line about this capture
        // ("It offers a pawn, and they almost always take it on f4") is the
        // same claim; the gambit's idea and verdict replace it.
        const captureSquare = thoughtKey(g).tag;
        for (let k = facts.length - 1; k >= 0; k -= 1) {
          if (facts[k].source === 'openingStory' && facts[k].squares.includes(captureSquare)) facts.splice(k, 1);
        }
        push([g], 'gambitIdea');
        standingSaid = true;
      }
    }
    if (!standingSaid && after0 && after0.mate == null) {
      const compLines = (i.reads?.after ?? []).filter((l) => l.mate == null && l.moves.length).map((l) => ({ moves: l.moves, studentCp: l.evaluation * (student === 'w' ? 1 : -1) }));
      for (const f of readBoardAll('compensation', { fenAfter, student, studentCp: after0.evaluation * (student === 'w' ? 1 : -1), line: after0.moves, lines: compLines })) {
        facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea: 'eval', weight: 48 });
        standingSaid = true;
      }
    }
    // THE STANDING WHEN THE MOVE CHANGED IT — Review's verdict and its board
    // reason, the one producer (`evalReading`). Compensation is the same idea
    // said with its reason, so it stands alone when it speaks.
    const before0 = i.reads?.before[0];
    if (!standingSaid && after0 && after0.mate == null && before0 && before0.mate == null) {
      // ONE STANDING IS ONE CLAIM: "you're losing — you're down a pawn" said on
      // move after move was the same claim (the say-once memory holds it).
      push(readBoardAll('standingRead', { words, student, before: before0, after: after0, lines: i.reads?.after ?? null }), 'evalRead');
    }
    // HIS GRADES IN A PLAYER'S WORDS (`evalWords`): the move's worth off the
    // board's own MultiPV read, whether the choice mattered, and the standing
    // it leaves (one claim with the standing above: `standing:<band>`).
    if (i.reads && i.reads.before.length > 0) {
      push(readBoardAll('evalWords', { words, student, before: i.reads.before, after: i.reads.after, priorCostsCp: i.moverPriorCostsCp ?? null }), 'evalRead');
      // HIS PLAIN JUDGEMENTS (`engineJudgements`, Builder b19): their own computer.
      push(readBoardAll('choiceWeights', { words, student, before: i.reads.before, after: i.reads.after }), 'evalRead');
      push(readBoardAll('engineJudgements', { words, student, before: i.reads.before, after: i.reads.after }), 'evalRead');
      push(readBoardAll('standingColour', { words, student, after: i.reads.after }), 'evalRead');
      // HIS RULES OF THUMB, TRIGGERED (`habitMoments`, Danya gold): material
      // just won, the grab, a threat over-valued, the centre locked or opened,
      // a piece moved twice, the assets and the won ending's order.
      push(readBoardAll('habitMoments', { words, student, history: i.history, statistics: i.bookStatistics, before: i.reads.before, after: i.reads.after, every: i.reads.everyAfter?.replies ?? null, clock: i.clock ?? null }), 'teachingMove');
    }
  }
  // PIECE SQUARES, PAWN WEAKNESSES AND THE KING (`squareReads`, Danya gold):
  // what the move's square does for its piece, what a pawn move leaves, and on
  // the board after it a stranded queen, the luft move, a king left in the
  // middle. Board geometry only, so every surface reads it.
  // JUDGEMENTS READ OFF THE BOARD (`boardJudgements`, Danya gold): a lag in
  // development that costs, a side turning passive, a healthy structure, a
  // safe king, a decisive threat, pressure on a wing — each on the move that
  // makes it news, off the engine's reads around the move where there are any.
  push(readBoardAll('boardJudgements', { words, student: mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b', history: i.history, after: i.reads?.after ?? [], passAfter: i.reads?.passAfter ?? [] }), 'teachingMove');
  // The square a move clears is "for" the piece the ENGINE's line brings there
  // (`engineLine`), on every surface alike: Review's `line` is the game's own
  // continuation, which may bring the piece there much later or never.
  push(readBoardAll('squareReads', { words, engineLine: engineSanLine(fenAfter, i.reads?.after[0]?.moves ?? null), student: mine === (sideOf(i.fenBefore) === 'w') ? 'w' : 'b' }), 'teachingMove');
  // THE REPLY TREE (his "if Black plays Qe7, you play d4, cementing the
  // knight"), through the one registry: the replies likely at this level and
  // the engine's best, each with the answer its own line proves, off the
  // lesson's read of every reply. The line's own next move is the line itself,
  // so its branch is not said again. A lesson shows its line: every move named.
  const every = i.reads?.everyAfter;
  if (i.moverIsStudent !== undefined && every && every.replies.length) {
    const student = mine ? sideOf(i.fenBefore) : sideOf(fenAfter);
    let next: string | null = null;
    try { const m = i.line?.[0] ? new Chess(fenAfter).move(i.line[0]) : null; next = m ? `${m.from}${m.to}${m.promotion ?? ''}` : null; } catch { next = null; }
    for (const f of readBoardAll('ifTheyPlay', { fen: fenAfter, replies: every.replies, rating: every.rating, student, seconds: (i.reads?.after ?? []).map((l) => l.moves), played: next, tense: 'live', liveBoard: null, madeBy: i.san })) {
      const { heldForm: _held, ...fact } = f;
      facts.push({ ...fact, namesStudentMove: false, source: 'ifTheyPlay', idea: fact.stakes && 'mate' in fact.stakes && fact.stakes.mate ? 'mate' : 'choice', weight: 60 });
    }
    // THE BAIT (WO-COACH-NEXT-TO-YOU-01 C4): the trap the student's move set —
    // the reply many players at this level choose that loses.
    for (const f of readBoardAll('baitSet', { fen: fenAfter, replies: every.replies, rating: every.rating, student, seconds: (i.reads?.after ?? []).map((l) => l.moves), played: next, tense: 'live', liveBoard: null, madeBy: i.san })) {
      facts.push({ ...f, namesStudentMove: false, source: 'baitSet', idea: f.stakes && 'mate' in f.stakes && f.stakes.mate ? 'mate' : 'choice', weight: 60 });
    }
  }
  // EVERY COMPUTER IN THE BASKET READS THE MOVE (David 2026-11-19: "We are
  // unifying the computers so all surfaces can use them if needed"): the
  // ones a single surface used to call for itself, now in the one fact set
  // every surface reads. Each answers for itself whether it has anything on
  // this move; what is said is the decider's and the writer's. (The rule a
  // clean move kept is here already: the fundamentals above read the same
  // computer as `principle`, so it is not read twice; so are the book read
  // (`openingTheoryFacts`), what the move stops (`moveStops`) and its new
  // threat (`moveThreat`) — the same computers under other entries.)
  {
    const mover = sideOf(i.fenBefore);
    const student: 'w' | 'b' = mine ? mover : (mover === 'w' ? 'b' : 'w');
    const bestUci = i.reads?.before[0]?.moves[0] ?? null;
    const bestSan = bestUci ? uciSan(i.fenBefore, bestUci) : null;
    const replyUci = i.reads?.reply ?? i.reads?.after[0]?.moves[0] ?? null;
    const replySan = replyUci ? uciSan(fenAfter, replyUci) : (i.line?.[0] ?? null);
    const fenAfterReply = replySan ? (afterSan(fenAfter, replySan) ?? fenAfter) : fenAfter;
    const historyAfter = [...i.history, i.san];
    const push = (fs: readonly CoachFact[], idea: IdeaKind, weight: number): void => {
      for (const f of fs) facts.push({ ...f, namesStudentMove: false, source: 'teachingMove', idea, weight });
    };
    push(readBoardAll('tiedDefender', { fenBefore: i.fenBefore, fenAfterMove: fenAfter, fenAfterReply, student }), 'pressure', 54);
    if (i.theirLast) push(readBoardAll('prophylaxisMissed', { prevFen: i.theirLast.fenBefore, studentSan: i.theirLast.san, fenBefore: i.fenBefore, san: i.san, student }), 'threat', 52);
    if (mine && i.costCp !== null) push(readBoardAll('structureMove', { fenBefore: i.fenBefore, san: i.san, student, cpLoss: Math.max(0, i.costCp), bestSan, bestUci: i.reads?.before[0]?.moves ?? [], reply: replySan, namesBetterMove: i.namesPlayedMove, namesStudentMoves: i.namesPlayedMove }), 'weakness', 50);
    push(readBoardAll('slipsOnLine', { history: historyAfter, student }), 'theory', 44);
    // THE PICTURE'S CONCLUSIONS (WO-PICTURE-01 P3/P6), last, on every
    // surface that reads this one fact set. On the board the move was made
    // on: the verdict read after the tries and the try that survives them
    // (`pictureReads`). On the board after it: the ledger, their one resource
    // and the target, read off every fact above that is about that board,
    // with the engine's lines there. Each keeps the student move it names (a
    // plan is a move): the surface's door decides whether it may be said.
    // THE STUDENT'S MOVE ONLY (David's Alapin, 2026-12-04): the verdict reads
    // the board the move was made on, and on THEIR move that board is gone by
    // the time it is said — "every direct try on your d-pawn on d5 fails" was
    // spoken after …exd5, with d5 now their pawn. Their choices are said by
    // the tries that refute them (`standingRefutations`), on their own board.
    for (const { f, idea, weight } of mine ? pictureReads({ fenBefore: i.fenBefore, student, reads: pictureTriesOf(i.reads) }) : []) {
      facts.push({ ...f, source: 'picture', idea, weight });
    }
    const lines = (i.reads?.after ?? []).map((l) => ({ moves: l.moves, cp: l.mate == null ? l.evaluation : null, mate: l.mate ?? null }));
    const picture: readonly CoachFact[] = [...facts];
    const pushPicture = (fs: readonly CoachFact[], idea: IdeaKind, weight: number): void => {
      for (const f of fs) facts.push({ ...f, source: 'picture', idea, weight });
    };
    pushPicture(readBoardAll('pictureLedger', { fen: fenAfter, student, lines, facts: picture }), 'weakness', 50);
    pushPicture(readBoardAll('pictureCounterplay', { fen: fenAfter, student, lines, facts: picture }), 'threat', 54);
    pushPicture(readBoardAll('pictureTarget', { fen: fenAfter, student, lines, facts: picture }), 'plan', 54);
  }
  // LINKED FACTS (`factLinks.ts`): two halves of one idea, made by two
  // computers, joined into one fact before the decider sees them.
  return linkFacts(withDecisionGap(planOwnsItsClaims(facts, (i.reads?.after ?? []).map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate ?? null }))), i, from, to, seat));
}

/** ONE OWNER PER CLAIM (review round 2, 2026-12-06): `planIdeas` owns the
 *  structure plan. Where it says a chain lever, their "counterplay is the push
 *  b3, against your pawn on c4" (`pictureCounterplay`, alive) is the same push
 *  on the same link; where it says their development next, "keep an eye on
 *  their Nge7" (`buildOpponentIntent`) is the same move. On the same board
 *  only — the other's emission is dropped, never the plan's. */
export function planOwnsItsClaims(facts: ThoughtFact[], afterLines: readonly { moves: string[]; cp: number; mate: number | null }[]): ThoughtFact[] {
  const plans = facts.filter((f) => f.computer === 'planIdeas');
  if (plans.length === 0) return facts;
  const planOf = (kind: string, f: ThoughtFact): ThoughtFact | undefined =>
    plans.find((p) => p.fen === f.fen && p.seat === f.seat && (p.claims[0] ?? '').startsWith(`plan-idea:${kind}:`));
  const sideOfClaim = (p: ThoughtFact): 'w' | 'b' => ((p.claims[0] ?? '').split(':')[2] === 'w' ? 'w' : 'b');
  const fromTo = (fen: string, san: string): string | null => {
    try { const m = new Chess(fen).move(san); return m ? `${m.from}${m.to}` : null; } catch { return null; }
  };
  return facts.filter((f) => {
    if (f.computer === 'pictureCounterplay' && (f.claims[0] ?? '').endsWith(':alive')) {
      const p = planOf('chain-lever', f);
      if (!p) return true;
      const [, to, ...hits] = f.squares;
      return !chainLeversOf(f.fen, sideOfClaim(p)).some((l) => l.move === to && hits.includes(l.hits));
    }
    if (f.computer === 'buildOpponentIntent') {
      const p = planOf('develop-next', f);
      if (!p) return true;
      const first = developNextOf(f.fen, sideOfClaim(p), afterLines)[0];
      return !(first && fromTo(f.fen, first) === `${f.squares[0]}${f.squares[1]}`);
    }
    return true;
  });
}

/** THE GROUPS THAT EXPLAIN ONE DECISION (rule 1, stakes.md §5.2): the move's
 *  facts, their side's answer to it, and the line that proves it. */
const DECISION_GROUPS: ReadonlySet<FactGroup> = new Set<FactGroup>(['move', 'theirSide', 'line']);

/** WHAT RIDES ON THE MOVE'S DECISION (WO-STORY-MATRIX-01 P1-10, rule 1): the
 *  gap between the move and the next-best, in expected score, off the
 *  lesson's or the record's fan before it — the best move against the
 *  runner-up, or a move worse than the best against the best (paid). Null
 *  when the fan cannot say (no reads, one line). */
export function decisionGap(fenBefore: string, uci: string, reads: IntentReads | null, costCp: number | null): number | null {
  const lines = reads?.before ?? [];
  if (lines.length === 0) return null;
  const best = moverCp(fenBefore, lines[0]);
  if (lines[0].moves[0] === uci) return lines[1] ? wcGap(best, moverCp(fenBefore, lines[1])) : null;
  const own = lines.find((l) => l.moves[0] === uci);
  if (own) return wcGap(best, moverCp(fenBefore, own));
  return costCp !== null ? wcGap(best, best - costCp) : null;
}

/** RULE 1 — ONE DECISION, ONE GAP: every fact explaining the move shares the
 *  move's gap, and a fact claims no more than its own proof shows
 *  (`wc = min(G, own)`): "develops with tempo, hitting the queen" and "attacks
 *  their queen" tie on Nc3 and the fitted weights decide; the queen's points
 *  belong to their next decision. With no gap known the whole group is
 *  `unmeasured` — a partial gap is never written (Build 4: partial coverage
 *  made stakes a switch). The choices are re-read on the same curve, against
 *  the best move's own score. */
function withDecisionGap(facts: ThoughtFact[], i: MoveThoughtInput, from: string, to: string, seat: FactSeat): ThoughtFact[] {
  const decision = `${i.fenBefore}|${seat}`;
  const promo = (() => { try { return new Chess(i.fenBefore).move(i.san).promotion ?? ''; } catch { return ''; } })();
  const g = decisionGap(i.fenBefore, `${from}${to}${promo}`, i.reads, i.costCp);
  const best = i.reads?.before[0] ? moverCp(i.fenBefore, i.reads.before[0]) : null;
  return facts.map((f) => {
    if (DECISION_GROUPS.has(f.group)) {
      if (g === null) return { ...f, stakes: NO_STAKES.unmeasured };
      const own = isStaked(f.stakes) ? stakeWc(f.stakes) : g;
      const wc = Math.min(g, own);
      return { ...f, stakes: { points: isStaked(f.stakes) ? f.stakes.points : wc, plies: 0, wc, decision, ...(isStaked(f.stakes) && f.stakes.mate ? { mate: f.stakes.mate } : {}) } };
    }
    if (f.group === 'choices' && best !== null && isStaked(f.stakes)) {
      return { ...f, stakes: { ...f.stakes, wc: wcGap(best, best - f.stakes.points * 100), decision } };
    }
    return f;
  });
}

/** A LESSON'S LINE FOR ONE MOVE (WO-ONE-COACH-01): the move's facts through
 *  the one composer with the lesson's say-once memory and phrase memory.
 *  Replaces the briefing's
 *  top-three clause list (`lessonBeat`), which picked by aspect weight alone,
 *  cut at three and never heard the move's job or its fundamentals. '' when
 *  nothing earned a word: silence beats a repeat. */
export function lessonThought(shown: Omit<MoveThoughtInput, 'phrases' | 'tense' | 'plainThreatsSeen' | 'moveReads' | 'soundPlies' | 'unpricedCredit'>, voice: LessonVoice, refuted: RefutedAlternative | null): string {
  // A lesson shows the move as it is played: its words are the present's. It
  // reads no student record, so a plain threat is taught.
  // A taught line is ungraded: no move of it is a loose-piece habit's evidence.
  const input: Omit<MoveThoughtInput, 'phrases'> = { ...shown, tense: 'now', plainThreatsSeen: false, moveReads: writerFor('lesson').moveReads, soundPlies: null,
    // A lesson's move is a taught book line: credited unpriced (the one praise rule).
    unpricedCredit: writerFor('lesson').unpricedCredit };
  // The line's story is at this move's ply: what it says is said here.
  voice.story.reach(plyOfFen(input.fenBefore));
  const facts = moveThoughtFacts({ ...input, phrases: voice.phrases });
  const alt = refuted ? refutedFact(refuted, input.fenBefore, input.moverIsStudent !== false ? 'student' : 'opponent') : null;
  const purpose = purposeFact(input, voice);
  const spoken = composeThought([...facts, ...(alt ? [alt] : []), ...(purpose ? [purpose] : []), ...studentMoveFacts(input), ...lessonBoardFacts(input)], 'lesson', voice, NOT_LED, null, moveSquaresOf(input.fenBefore, input.san)).spoken;
  // The lesson's wording memory learns what this move SAID (`phrasesSpoken`), never what it computed.
  phrasesSpoken(voice.phrases, [spoken]);
  return spoken;
}

/** The story's lines that are about the move itself (its price, what their
 *  setup chose) — the ones a question about that move may hear. */
const MOVE_STEPS_OF_STORY: ReadonlySet<string> = new Set(['yours', 'theirs']);

/** THE QUESTION PICKS THE IDEAS (the reversed matrix, David 2026-11-06:
 *  "help answer questions from users"). A question about a move is answered by
 *  the same facts a lesson says on it, through the same composer, keeping only
 *  the groups the question asks about ("why did they play that?" — their
 *  move, their side, the danger, the line; `questionThought.QUESTION_IDEAS`):
 *  one ordering for every surface, never a lane's own stack of sentences. */
export function questionThought(asked: Omit<MoveThoughtInput, 'phrases' | 'tense' | 'moveReads' | 'soundPlies' | 'unpricedCredit'>, groups: ReadonlySet<FactGroup>, refuted: RefutedAlternative | null, reason: DecisiveReason | null,
  /** Claims the answer already says ahead of the thought (the why unit's,
   *  `whyUnitClaims`) — a fact that says only these is its second producer. */
  saidClaims: ReadonlySet<string> = new Set(),
): ComposedThought {
  // A question is answered on the board in front of the student, in the present.
  const input: Omit<MoveThoughtInput, 'phrases'> = { ...asked, tense: 'now', moveReads: writerFor('chat').moveReads, soundPlies: null, unpricedCredit: writerFor('chat').unpricedCredit };
  const voice = newLessonVoice();
  voice.story.reach(plyOfFen(input.fenBefore));
  const facts = moveThoughtFacts({ ...input, phrases: voice.phrases });
  const alt = refuted ? refutedFact(refuted, input.fenBefore, input.moverIsStudent !== false ? 'student' : 'opponent') : null;
  const purpose = purposeFact(input, voice);
  const next = reason ? nextBestFact(reason, input.fenBefore, input.moverIsStudent !== false ? 'student' : 'opponent') : null;
  // The board reads a lesson says on the move answer a question about it too
  // (David 2026-11-17: "Learn needs to be able to answer the questions about the line").
  const all = [...facts, ...(alt ? [alt] : []), ...(next ? [next] : []), ...(purpose ? [purpose] : []), ...studentMoveFacts(input), ...lessonBoardFacts(input)];
  // A story line about the board, not the move ("both kings are on the
  // kingside"), answers no question about a move: the lesson's thread only.
  const saysOnlySaid = (f: ThoughtFact): boolean => { const own = ownClaims(f); return own.length > 0 && own.every((c) => saidClaims.has(c)); };
  return composeThought(all.filter((f) => groups.has(f.group) && !(f.source === 'openingStory' && !MOVE_STEPS_OF_STORY.has(f.step)) && !saysOnlySaid(f)), 'chat', voice, NOT_LED, null, moveSquaresOf(input.fenBefore, input.san));
}

/** A "Learn how to think" step board: the board the question was asked on
 *  (the student to move), the engine's best line from it (UCI, [] unknown),
 *  the student's own move from it where the board came from their game, and
 *  the opponent's move that made it. */
export interface StepBoard {
  fen: string;
  pv: readonly string[];
  played: string | null;
  theirLast: { fenBefore: string; san: string } | null;
}

/** THE REGISTRY READS A STEP BOARD CARRIES: every board computer whose
 *  context a step board can fill, each as the idea it states. One list, so a
 *  computer reached here is reached on every step whose table row names it. */
const STEP_BOARD_READS: ReadonlyArray<{ idea: IdeaKind; read: (b: StepBoard, student: 'w' | 'b') => CoachFact[] }> = [
  { idea: 'rescue', read: (b, student) => readBoardAll('trapped', { fen: b.fen, student }) },
  { idea: 'unpin', read: (b, student) => readBoardAll('pinBreakOwn', { fen: b.fen, student }) },
  { idea: 'tactic', read: (b) => readBoardAll('queenGrabTrap', { fen: b.fen }) },
  { idea: 'weakness', read: (b, student) => readBoardAll('structureBoard', { fen: b.fen, student }) },
  { idea: 'prevent', read: (b) => (b.pv.length ? readBoardAll('prophylaxis', { fen: b.fen, engineFirstMoves: [b.pv[0]] }) : []) },
  { idea: 'order', read: (b) => (b.pv.length >= 3 ? readBoardAll('enablingMove', { fen: b.fen, pv: b.pv }) : []) },
  { idea: 'weakness', read: (b, student) => (b.pv.length ? readBoardAll('priorityFirst', { fen: b.fen, student, bestUci: b.pv[0] }) : []) },
  { idea: 'tactic', read: (b, student) => readBoardAll('tacticGeometry', { fen: b.fen, me: student, pv: b.pv, ...(b.theirLast ? { lastOpponentMove: b.theirLast } : {}), register: 'live' }) },
  { idea: 'guard', read: (b, student) => (b.played ? readBoardAll('countMethod', { fenBefore: b.fen, playedSan: b.played, student, costCp: null }) : []) },
  { idea: 'threat', read: (b, student) => (b.theirLast ? readBoardAll('obligationLifted', { fenBefore: b.theirLast.fenBefore, fenAfter: b.fen, student }) : []) },
  { idea: 'weakness', read: (b, student) => (b.theirLast ? readBoardAll('structureTheirMove', { fenBefore: b.theirLast.fenBefore, san: b.theirLast.san, student }) : []) },
];

/** THE BOARD READS A LESSON'S MOVE CARRIES (WO-SPEEDRUN-01: "It's not just
 *  how to think that needs unification. It's all coach surfaces"): the same
 *  registry reads Review makes on a move, in the same seats — the opponent's
 *  move lifts an obligation, lets a pinned piece of yours walk out, lets your
 *  pin be broken, sets a queen grab, changes the structure; your move plays the
 *  engine's order or its priority. A read of the board ITSELF (a pin break, a
 *  queen grab, the structure) speaks on the move only when THE MOVE MADE IT:
 *  the same read on the board before the move did not find it. A lesson walks
 *  every move of a line, and a standing fact said on every move is a recital. */
const LESSON_MOVE_READS: ReadonlyArray<{ idea: IdeaKind; seat: 'opponent' | 'student'; standing: boolean; read: (fen: string, i: Omit<MoveThoughtInput, 'phrases'>, student: 'w' | 'b', fenAfter: string) => CoachFact[] }> = [
  { idea: 'threat', seat: 'opponent', standing: false, read: (_f, i, student, fenAfter) => readBoardAll('obligationLifted', { fenBefore: i.fenBefore, fenAfter, student }) },
  { idea: 'weakness', seat: 'opponent', standing: false, read: (_f, i, student) => readBoardAll('structureTheirMove', { fenBefore: i.fenBefore, san: i.san, student }) },
  { idea: 'unpin', seat: 'opponent', standing: true, read: (fen, _i, student) => readBoardAll('pinBreakOwn', { fen, student }) },
  { idea: 'unpin', seat: 'opponent', standing: true, read: (fen, _i, student) => {
    let pins: string[] = [];
    try { pins = detectTactics(fen).tactics.filter((t) => t.type === 'pin' && t.beneficiary === student && t.involvedSquares[1]).map((t) => t.involvedSquares[1]); } catch { pins = []; }
    return pins.flatMap((pinned) => readBoardAll('pinBreakTheirs', { fen, student, pinned }));
  } },
  { idea: 'tactic', seat: 'opponent', standing: true, read: (fen) => readBoardAll('queenGrabTrap', { fen }) },
  // Their pawn offers to open the centre: the better-developed student opens
  // it, the student behind keeps it shut (bc8, KwbAHRLJ1RY#46) — read on the
  // student's board with the engine's read of it, as Learn reads it.
  { idea: 'center', seat: 'opponent', standing: false, read: (fen, i, student) => {
    let tm: { from: string; to: string; piece: string } | null = null;
    try { const m = new Chess(i.fenBefore).move(i.san.replace(/[!?]+$/, '')); tm = { from: m.from, to: m.to, piece: m.piece }; } catch { tm = null; }
    const scored = (i.reads?.after ?? []).filter((l) => l.moves[0] && l.mate == null).map((l) => ({ uci: l.moves[0], studentCp: seatCp(l, student), line: l.moves }));
    const uci = tm ? openCentreCapture(fen, student, tm) : null;
    if (!uci || !scored.length) return [];
    return readBoardAll('openCentre', { fen, student, theirMove: tm, best: scored[0], capture: scored.find((x) => x.uci === uci) ?? null, others: scored.slice(1) });
  } },
  // After their move, the student's turn: the move a player is drawn to that
  // fails (WO-DANYA-READS-01 group 4), read off the fan after the move — each
  // line a read of its first move. The same claim the move ruled out after the
  // student's move makes (`temptingKey`), so it is said once.
  { idea: 'choice', seat: 'opponent', standing: false, read: (fen, i, student) => {
    const after = i.reads?.after ?? [];
    return after.length >= 2 ? readBoardAll('temptingNow', { fen, student, rating: DEFAULT_STUDENT_RATING, priorMove: { fenBefore: i.fenBefore, san: i.san },
      reads: after.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: l.earlier?.moves ?? null })) }) : [];
  } },
  { idea: 'order', seat: 'student', standing: false, read: (_f, i) => { const pv = i.reads?.before[0]?.moves ?? []; return pv.length >= 2 ? readBoardAll('enablingMove', { fen: i.fenBefore, pv }) : []; } },
  { idea: 'weakness', seat: 'student', standing: false, read: (_f, i, student) => { const b = i.reads?.before[0]?.moves[0]; return b ? readBoardAll('priorityFirst', { fen: i.fenBefore, student, bestUci: b }) : []; } },
  { idea: 'weakness', seat: 'student', standing: true, read: (fen, _i, student) => readBoardAll('structureBoard', { fen, student }) },
  // The geometry a move leaves (an overload, a line through two pieces), read
  // as Review reads it after either seat's move, on the engine's line after it.
  { idea: 'tactic', seat: 'student', standing: true, read: (fen, i, student) => readBoardAll('tacticGeometry', { fen, me: student, pv: i.reads?.after[0]?.moves ?? [], register: 'live' }) },
  // The student's own move read as the first move of its own line (OMpu #312:
  // d7 draws the knight off h7, then h4 goes after the other guard), on the
  // engine's line after it.
  { idea: 'tactic', seat: 'student', standing: false, read: (_f, i, student) => {
    const after = i.reads?.after[0]?.moves ?? [];
    if (after.length < 2) return [];
    let uci: string | null = null;
    try { const c = new Chess(i.fenBefore); if (c.turn() !== student) return []; const m = c.move(i.san); uci = `${m.from}${m.to}${m.promotion ?? ''}`; } catch { return []; }
    return readBoardAll('tacticGeometry', { fen: i.fenBefore, me: student, pv: [uci, ...after], register: 'live' });
  } },
  { idea: 'tactic', seat: 'opponent', standing: true, read: (fen, i, student) => readBoardAll('tacticGeometry', { fen, me: student, pv: i.reads?.after[0]?.moves ?? [], lastOpponentMove: { fenBefore: i.fenBefore, san: i.san }, register: 'live' }) },
];

/** The lesson's board reads on its move (`LESSON_MOVE_READS`), each a fact. */
export function lessonBoardFacts(i: Omit<MoveThoughtInput, 'phrases'>): ThoughtFact[] {
  if (i.moverIsStudent === undefined) return [];
  let fenAfter: string;
  try { const c = new Chess(i.fenBefore); c.move(i.san.replace(/[!?]+$/, '')); fenAfter = c.fen(); } catch { return []; }
  const mover = sideOf(i.fenBefore);
  const student: 'w' | 'b' = i.moverIsStudent === (mover === 'w') ? 'w' : 'b';
  const seat = i.moverIsStudent ? 'student' : 'opponent';
  const out: ThoughtFact[] = [];
  for (const r of LESSON_MOVE_READS) {
    if (r.seat !== seat) continue;
    let facts: CoachFact[];
    try { facts = r.read(fenAfter, i, student, fenAfter); } catch { facts = []; }
    if (r.standing && facts.length) {
      let before: ReadonlySet<string>;
      try { before = new Set(r.read(i.fenBefore, i, student, fenAfter).map((f) => f.id)); } catch { before = new Set(); }
      facts = facts.filter((f) => !before.has(f.id));
    }
    for (const f of facts) {
      const { heldForm: _held, ...fact } = f;
      out.push({ ...fact, namesStudentMove: false, source: 'boardRead', idea: r.idea, weight: 50 });
    }
  }
  return out;
}

/** THE STEP'S TEACHING (David 2026-11-17: "Make sure how to think gets these
 *  computers … a unified coach structure. That is a non negotiable rule."). A
 *  "Learn how to think" step is taught with the same facts every surface says:
 *  the one composer's facts on the step's move (`asked`, null on a board with
 *  no move to explain) and the registry's reads of the step board, kept to
 *  the computers that serve THIS step (`THINK_STEP`), in the thought's order. */
export function stepThought(step: ThinkingStep, board: StepBoard, asked: Omit<MoveThoughtInput, 'phrases' | 'tense' | 'moveReads' | 'soundPlies' | 'unpricedCredit'> | null): ComposedThought {
  const voice = newLessonVoice();
  const all: ThoughtFact[] = [];
  if (asked) {
    const input: Omit<MoveThoughtInput, 'phrases'> = { ...asked, tense: 'now', moveReads: writerFor('think').moveReads, soundPlies: null, unpricedCredit: writerFor('think').unpricedCredit };
    voice.story.reach(plyOfFen(input.fenBefore));
    all.push(...moveThoughtFacts({ ...input, phrases: voice.phrases }), ...studentMoveFacts(input));
  }
  const student = sideOf(board.fen);
  for (const r of STEP_BOARD_READS) {
    for (const f of r.read(board, student)) {
      const { heldForm: _held, ...fact } = f;
      all.push({ ...fact, namesStudentMove: false, source: 'boardRead', idea: r.idea, weight: 50 });
    }
  }
  return composeThought(all.filter((f) => thinkStepOf(f.computer) === step), 'lesson', voice, NOT_LED, null, null);
}

/** WHAT LEARN'S STUDENT-MOVE LANES MAY SAY IN A LESSON, AND AS WHICH IDEA
 *  (WO-STORY-MATRIX-01 P1-9c): one answer per lane `studentMoveTeaching`
 *  (and its `orderTeaching`) can emit. Null = not said in a lesson, with the
 *  reason. A lane missing here is never said in a lesson (gate:
 *  `moveThoughtFacts.test` — every lane the bundle emits is answered). */
export const LESSON_STUDENT_LANE: Partial<Record<LearnLane, IdeaKind | null>> = {
  // Which piece takes back and why ("…exd5 frees your bishop; …Qxd5 would
  // just lose the queen to Nxd5"): the other captures weighed, a choice.
  recapture: 'choice',
  fileRace: 'file',
  trade: 'trade',
  timing: 'tempo',
  kingAttack: 'attack-king',
  ruleException: 'develop',
  falseAlarm: 'threat',
  pushOrHold: 'passed-pawn',
  structureJudgement: 'weakness',
  pawnEnding: 'king-activity',
  // Which piece takes back, and why the other capture fails ("Qxd5 would just
  // lose the queen to Nxd5"): a choice weighed, not the recapture itself.
  captureChoice: 'choice',
  tradeLedger: 'trade',
  openingEquivalence: 'develop',
  breakRace: 'passed-pawn',
  holdResource: 'prevent',
  kickMap: 'tempo',
  patternFails: 'tactic',
  // The line a winning move wins: the lesson's own played-out line says it
  // (deliberation, `moverLineProof`) — said twice otherwise.
  movePoint: null,
  // "Not yet": the lesson's in-between-move fact owns it (`inBetweenMove`).
  notYetPlayed: null,
  // A games-database statistic is not a reason (WO-ONE-COACH-01 map).
  strongChoice: null,
  // A slip's habits: a taught line's move is never the student's slip.
  kneeJerk: null,
  blunderCheck: null,
  autopilot: null,
  keepPressing: null,
};

/** Learn's student-move bundle, read for a lesson's move by the student
 *  (both reads and the move's cost from the lesson's engine pass), each lane
 *  said as the idea the table names. Lesson-only: Review calls the bundle
 *  through its own producers. */
export function studentMoveFacts(i: Omit<MoveThoughtInput, 'phrases'>): ThoughtFact[] {
  if (i.moverIsStudent !== true) return [];
  const me = sideOf(i.fenBefore);
  const best = i.reads?.before[0];
  const after = i.reads?.after[0];
  let bestSan: string | null = null;
  try {
    const u = best?.moves[0];
    if (u) bestSan = new Chess(i.fenBefore).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;
  } catch { bestSan = null; }
  const cpAfter = after && after.mate == null ? after.evaluation * (me === 'w' ? 1 : -1) : null;
  let out: ReturnType<typeof studentMoveTeaching>;
  try {
    out = studentMoveTeaching({
      theory: i.theory, namesStudentMoves: true, unpricedCredit: i.unpricedCredit,
      fenBefore: i.fenBefore, san: i.san.replace(/[!?]+$/, ''),
      history: [...i.history, i.san.replace(/[!?]+$/, '')],
      cpLoss: i.costCp,
      bothCp: !!best && !!after && best.mate == null && after.mate == null,
      bestSan, bestLine: best, reply: i.line?.[0] ?? null,
      linesAfter: (i.reads?.after ?? []).map((l) => l.moves),
      cpAfter, ...(i.reads ? { topLines: i.reads.before } : {}),
    });
  } catch { return []; }
  const facts: ThoughtFact[] = [];
  for (const t of out) {
    const idea = LESSON_STUDENT_LANE[t.lane];
    if (!idea) continue;
    // The opening this board is, read on the board after THEIR reply: the
    // composer reads it on the move's own board (`openingEquivalence` above),
    // so a lesson never says the next board's transposition on this move
    // ("Take back your c3 and their …d6" on the c3 beat, before …Nc6).
    if (t.computer === 'openingEquivalence') continue;
    const { lane: _lane, event: _event, arrows: _arrows, evidence: _evidence, ownMoveReason: _own, ...fact } = t;
    facts.push({ ...fact, id: `studentMove:${t.lane}:${facts.length}`, source: 'studentMove', idea, weight: 50 });
  }
  return facts;
}

/** WHAT THE MOVE PREPARES, PROVEN, WITH THE RULE BEHIND IT (WO-STORY-MATRIX-01
 *  P1-9c): the follow-up the move made possible, read against the null-move
 *  reads (`moveIntent`), and once a lesson the principle that makes that
 *  follow-up worth it (`intentRule` → `ruleForPurpose`, "…and castling is
 *  worth it because …") — Learn's own line. A lesson only: Review says the
 *  move's purpose through its own intent read. Null without the pass reads,
 *  which are the proof. */
export function purposeFact(i: Omit<MoveThoughtInput, 'phrases'>, voice: LessonVoice): ThoughtFact | null {
  if (!i.reads || i.moverIsStudent === undefined) return null;
  // The rule is said on the board where the prepared move would be played:
  // after the reply in the line, with the rules the lesson has taught there.
  const ruleBoard = ((): { fen: string; taught: ReadonlySet<string> } | null => {
    const reply = i.line?.[0];
    if (!reply) return null;
    try {
      const c = new Chess(i.fenBefore);
      c.move(i.san);
      c.move(reply);
      return { fen: c.fen(), taught: keysUnder(voice.story.heard(c.fen()).claims, STORY_KEY.principle('')) };
    } catch { return null; }
  })();
  const words: MoveWords = { fenBefore: i.fenBefore, san: i.san, moverIsStudent: i.moverIsStudent, tense: i.tense, namesPlayedMove: i.namesPlayedMove };
  const f = readBoard('movePurpose', { words, reads: i.reads, line: i.line, costCp: i.costCp, ruleBoard });
  return f ? { ...f, source: 'purpose', idea: 'prepare', weight: 58 } : null;
}

/** THE NEXT-BEST MOVE, AS A CHOICE (the reversed matrix, 2026-11-06): "why
 *  is it best?" asks what the move does AND why the others fall short. The
 *  decisive reason's other moves (`DecisiveReason.choice`: "Anything else,
 *  like a3, gives up about half a point", "The other plan is O-O…", "Bxh7+?
 *  That drops the queen") are the choices step; what the move does is the
 *  move's own facts. Null when the reason says nothing about the other moves. */
export function nextBestFact(r: DecisiveReason, fenBefore: string, seat: FactSeat): ThoughtFact | null {
  const text = r.choice;
  if (!text) return null;
  const said = close(text);
  let squares: string[] = [];
  try { if (r.nextBestSan) { const m = new Chess(fenBefore).move(r.nextBestSan); squares = [m.from, m.to]; } } catch { squares = []; }
  const mover = sideOf(fenBefore);
  const student = seat === 'student' ? mover : mover === 'w' ? 'b' : 'w';
  const line = r.about === 'alternative' && r.line ? lineProof(r.line, lineSeatAt(r.line.fen, student)) : null;
  return {
    id: 'decisiveReason:next-best', namesStudentMove: false,
    // "About as good" is no cost: it rides on nothing, so a choice the board
    // proves (the other squares, the other move's refutation) leads the step.
    ...placeFact('refuted', seat), computer: 'decisiveReason', source: 'alternatives', idea: 'choice', text: said, squares, weight: r.kind === 'close' ? 40 : 52,
    thread: LOCAL_THREAD, stakes: stakesOf('refuted', r.kind === 'close' ? null : costStakes(r.gapCp)), proof: line ?? squaresProof(said, squares) ?? NO_PROOF.description, seat, fen: fenBefore,
    claims: [`refuted:${(r.nextBestSan ?? '').replace(/[+#!?]+$/, '')}`],
  };
}

/** THE MOVE MOST PLAYERS CHOOSE HERE INSTEAD, AS A CHOICE (WO-STORY-MATRIX-01
 *  P1-9): what it costs and the line that punishes it (`refutedFromFan`), in
 *  the choices step beside the engine's own rule-outs — so the composer, not a
 *  splice after it, decides which of them the move's thought says. Lessons
 *  read it off the games database; null where a surface has none. */
export function refutedFact(r: RefutedAlternative, fenBefore: string, seat: FactSeat): ThoughtFact {
  const said = close(r.text);
  let squares: string[] = [];
  try { const am = new Chess(fenBefore).move(r.alt); squares = [am.from, am.to]; } catch { squares = []; }
  return {
    id: 'refutedFromFan:0', namesStudentMove: false,
    ...placeFact('common-wrong', seat), computer: 'refutedFromFan', source: 'refuted', idea: 'choice', text: said, squares, weight: 55,
    thread: LOCAL_THREAD, stakes: stakesOf('common-wrong', costStakes(r.costCp)), proof: refutedAltProof(fenBefore, r) ?? squaresProof(said, squares) ?? NO_PROOF.description, seat, fen: fenBefore,
    claims: [`refuted:${r.alt.replace(/[+#!?]+$/, '')}`],
  };
}

/** A move in UCI or SAN on `fen`, as SAN (null when it does not play). */
function uciSan(fen: string, mv: string): string | null {
  try {
    const c = new Chess(fen);
    const m = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(mv) ? c.move({ from: mv.slice(0, 2), to: mv.slice(2, 4), promotion: mv[4] }) : c.move(mv);
    return m.san;
  } catch { return null; }
}

/** The board after a SAN move (null when it does not play). */
function afterSan(fen: string, san: string): string | null {
  try { const c = new Chess(fen); c.move(san); return c.fen(); } catch { return null; }
}

/** THE KING WALKED BY HAND, both seats (his Scotch Gambit game,
 *  2026-11-04) — the one read every surface takes: where the king goes when it
 *  must walk, the castling-by-hand plan and each step of it, the bishop kept
 *  home to block a check, the rule of thumb when the king steps out of the
 *  centre. `lines`: the engine's lines before the move (the fan, or the
 *  record's best line); `bestUci`: the engine's best move there. */
export function kingWalkReads(r: { fenBefore: string; san: string; student: Color; lines: ReadonlyArray<{ moves: readonly string[] }> | null; bestUci: string | null }): Array<{ id: 'kingSquares' | 'castleByHand' | 'keptHome' | 'kingFromCentre'; f: BoardFact<'kingSquares' | 'castleByHand' | 'keptHome' | 'kingFromCentre'>; idea: IdeaKind; weight: number }> {
  const at = { fenBefore: r.fenBefore, san: r.san, student: r.student };
  return [
    ...readBoardAll('kingSquares', { ...at, lines: r.lines, bestUci: r.bestUci }).map((f) => ({ id: 'kingSquares' as const, f, idea: 'choice' as IdeaKind, weight: 60 })),
    ...readBoardAll('castleByHand', at).map((f) => ({ id: 'castleByHand' as const, f, idea: 'king-safety' as IdeaKind, weight: 60 })),
    ...readBoardAll('keptHome', at).map((f) => ({ id: 'keptHome' as const, f, idea: 'king-safety' as IdeaKind, weight: 60 })),
    ...readBoardAll('kingFromCentre', at).map((f) => ({ id: 'kingFromCentre' as const, f, idea: 'king-safety' as IdeaKind, weight: 60 })),
  ];
}

/** THE MOVES A PLAYER WEIGHS, both seats (weighedMoves, 2026-11-05) — the one
 *  read every surface takes: the natural move that fails and its line, the
 *  move of the same worth and what separates them, the piece's other squares
 *  and what goes wrong on each. The square choice is not asked of a piece the
 *  engine's better move took elsewhere when the move cost an inaccuracy or
 *  more (`beaten`). `rating`: the student's eye (a lesson's is the cold-start
 *  one); `namesStudentMoves`: the writer's setting. */
/** The fan before a move, with the move PLAYED read on its own line where
 *  the fan has none of it: the move, then the engine's best line from the
 *  board after it (that line's score is the move's). `whyNotMove` reads the
 *  played move's board reason off it. */
export function withPlayedRead(reads: readonly WeighRead[] | null, fenBefore: string, san: string, after: { evaluation: number; mate: number | null; moves: readonly string[] } | null, ownBoard = false): readonly WeighRead[] | null {
  if (!reads || !after) return reads;
  let uci: string;
  try { const m = new Chess(fenBefore).move(san); uci = `${m.from}${m.to}${m.promotion ?? ''}`; } catch { return reads; }
  // `ownBoard`: the move played is read on the board it made (the read of
  // that board, a ply deeper than the fan's line for it) in place of the
  // fan's line — what actually goes wrong after an error (INCkZz #221: the
  // fan has Nc3 …Bb4, the board after it …Bxf3).
  // Not when the fan's own top line IS the move played: then it was no error,
  // and a deeper read would only reshuffle it among the tries (Nd2NeAbF3k8
  // #120: Nxd5, the engine's own choice, lost its verdict).
  if (ownBoard && reads[0]?.moves[0] !== uci) return [...reads.filter((r) => r.moves[0] !== uci), { evaluation: after.evaluation, mate: after.mate, moves: [uci, ...after.moves], ownBoard: true }];
  if (reads.some((r) => r.moves[0] === uci)) return reads;
  return [...reads, { evaluation: after.evaluation, mate: after.mate, moves: [uci, ...after.moves], ownBoard: true }];
}

export function weighedReads(r: { fenBefore: string; san: string; student: Color; rating: number; reads: readonly WeighRead[] | null; priorMove: { fenBefore: string; san: string } | null; bestUci: string | null; costCp: number | null; namesStudentMoves: boolean }): Array<{ id: 'temptingRefuted' | 'alsoGood' | 'squareChoice'; f: BoardFact<'temptingRefuted' | 'alsoGood' | 'squareChoice'>; weight: number }> {
  const at = { fenBefore: r.fenBefore, san: r.san, student: r.student, rating: r.rating, reads: r.reads };
  const beaten = r.costCp !== null && r.costCp >= INACCURACY_CP ? r.bestUci : null;
  return [
    ...readBoardAll('temptingRefuted', { ...at, priorMove: r.priorMove }).map((f) => ({ id: 'temptingRefuted' as const, f, weight: 55 })),
    ...readBoardAll('alsoGood', at).map((f) => ({ id: 'alsoGood' as const, f, weight: 45 })),
    ...readBoardAll('squareChoice', { ...at, priorMove: r.priorMove, beaten, namesStudentMoves: r.namesStudentMoves }).map((f) => ({ id: 'squareChoice' as const, f, weight: 50 })),
  ];
}

/** THE TRIES THE PICTURE READS (WO-PICTURE-01 P6): the surface's read of
 *  every try on the board (`reads.tries`, the tapped read), else the
 *  candidates' reads (`reads.weigh`, Review's record), else the fan before
 *  the move — each line a read of its first move. Null under two reads: one
 *  read is no try against another. */
export function pictureTriesOf(reads: IntentReads | null): readonly WeighRead[] | null {
  if (!reads) return null;
  const tries = reads.tries ?? reads.weigh
    ?? reads.before.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: l.earlier?.moves ?? null }));
  return tries.length >= 2 ? tries : null;
}

/** THE PICTURE'S VERDICT AND PLAN on the board a move was made on
 *  (WO-PICTURE-01 P3/P6): "better, but hard to finish — …Qf6 and …c4 fail",
 *  and the try that survives them, through the one registry, from the mover's
 *  seat. Every surface reads it through the one fact set; the record files
 *  the same question (`moveInsight.planPosed`). */
export function pictureReads(r: { fenBefore: string; student: Color; reads: readonly WeighRead[] | null }): Array<{ f: BoardFact<'pictureVerdict' | 'picturePlan'>; idea: IdeaKind; weight: number }> {
  if (!r.reads) return [];
  const lines: AnalysisLine[] = r.reads.map((l, k) => ({ rank: k + 1, depth: 0, evaluation: l.evaluation, mate: l.mate, moves: [...l.moves] }));
  const ctx = { fen: r.fenBefore, student: r.student, rating: DEFAULT_STUDENT_RATING, reads: r.reads, considered: consideredTries(r.fenBefore), refuted: null, lines };
  return [
    ...readBoardAll('pictureVerdict', ctx).map((f) => ({ f, idea: 'eval' as IdeaKind, weight: 58 })),
    ...readBoardAll('picturePlan', ctx).map((f) => ({ f, idea: 'plan' as IdeaKind, weight: 60 })),
  ];
}

/** What a surface knows of the move's GRADE, for the known slips: a move the
 *  grade called sound is never called a slip; the punishment its verdict
 *  names is the slip's; the alternative the next move refutes is said with
 *  the trap ahead. Null: no grade (a lesson's model
 *  line, an asked read). */
export interface MoveGrade {
  sound: boolean;
  punish: string | null;
  nextAlt: string | null;
}

/** THE KNOWN MISTAKES AND TRAPS, both seats (David 2026-11-04: "it needs to be
 *  in review for sure"), from the club gem index — the one read every surface
 *  takes: the slip this move played, said as why it was a mistake (never
 *  against a grade that called it sound), or else the slip waiting at the
 *  board the move reached, when the game went another way. */
export function knownSlipReads(r: { fenBefore: string; fenAfter: string; san: string; next: string | null; student: Color; index: KnownSlipIndex | null; graded: MoveGrade | null; told: number }): Array<BoardFact<'knownSlip' | 'trapAhead'>> {
  const told = r.told;
  const played = r.graded?.sound ? [] : readBoardAll('knownSlip', { fen: r.fenBefore, gems: knownSlipsAt(r.index, r.fenBefore), played: r.san, student: r.student, verdictPunish: r.graded?.punish ?? null, saidNext: null, told });
  if (played.length > 0) return played;
  return readBoardAll('trapAhead', { fen: r.fenAfter, gems: knownSlipsAt(r.index, r.fenAfter), played: r.next, student: r.student, verdictPunish: null, saidNext: r.graded?.nextAlt ?? null, told, famousFrom: { fenBefore: r.fenBefore, san: r.san } });
}

function sideOf(fen: string): 'w' | 'b' {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

/** A ROUTINE MOVE PASSES IN SILENCE (David 2026-12-05, reading the Nimzo-Larsen
 *  tape: "these sentences are garbage"; the transcripts: a book move,
 *  development or castling goes by without a word unless it answers something).
 *  A stock phrase — develop, centre, castle, space — from the move's own
 *  readers, naming no unit of theirs, only restates what anyone sees: the
 *  quiet-move rule (`composeThought`) says nothing for a step of nothing else.
 *  "d4 opens up the center, challenging their pawn on c5" names their pawn and
 *  is the move's answer; "e5 stakes out the center and grabs space" is not. */
function routineMove(f: CoachFact, idea: IdeaKind, source: ThoughtSource): boolean {
  if (!STOCK_PHRASE.has(idea) || (source !== 'fundamental' && source !== 'moveJob' && source !== 'boardTeacher')) return false;
  let board: Chess;
  try { board = new Chess(f.fen); } catch { return false; }
  const theirs = board.turn();
  return !f.squares.some((sq) => board.get(sq as Square)?.color === theirs);
}

/** The squares a move came from and landed on (null when it does not play) —
 *  what the composer ranks first (`thoughtComposer.touchesMove`). */
export function moveSquaresOf(fenBefore: string, san: string): ReadonlySet<string> | null {
  try { const m = new Chess(fenBefore).move(san); return m ? new Set([m.from, m.to]) : null; } catch { return null; }
}

/** A path of UCI moves from `fen` as SAN, a Black move marked "…"; null when
 *  a move is not legal. */
function markedPathSans(fen: string, path: readonly string[]): string[] | null {
  try {
    const c = new Chess(fen);
    return path.map((u) => { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return `${m.color === 'b' ? '…' : ''}${m.san}`; });
  } catch { return null; }
}
