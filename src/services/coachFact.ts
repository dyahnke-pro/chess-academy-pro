// CoachFact — THE ONE FACT SHAPE (WO-STORY-MATRIX-01 Phase 1, David
// 2026-10-30: "We need a matrix that is able to run these all, filter them
// down, and produce sentences that are meaningful to the game/position and
// create a story that follows the game" → "We start by wiring in the
// computers").
//
// The matrix runs on ONE fact object. Every fact says WHAT KIND of fact it is
// (`kind`, the one vocabulary), the GROUP that kind belongs to (one of the
// fourteen the matrix's regions are built from), and the COMPUTER that made it
// — each REQUIRED, each answered in one table, so a new kind, group or
// computer fails to compile until someone places it:
//   - `FACT_GROUP`: a new kind needs a group;
//   - `GROUP_STEP`: a new group needs its step of the thought;
//   - `COMPUTER_CATALOG`: a new computer needs a row.
// The step a fact is said in is DERIVED (`GROUP_STEP[FACT_GROUP[kind]](seat)`),
// never set by hand — four step tables that disagreed with each other is the
// drift this file exists to end.
//
// A LEAF: types and tables — no chess.
import type { TryRole } from './tryLines';
import type { FactKind } from './reviewFacetRank';
import type { ThoughtStep } from './thoughtComposer';
import type { AspectKind } from './reviewMoveBriefing';
import { NO_STAKES, type NoStakes, type Stakes } from './factStakes';
import type { FactProof } from './proof';
import type { SpokenLine } from './voicePackage';
import type { WeaknessSignal } from './weaknessSignal';
import type { ThreadKey, PictureConclusionId } from './gameStory';
import type { TacticType } from '../types';
import type { FacetRole } from './reviewFacetRank';
import type { StoryBeat } from './openingStory';
import type { MisconceptionTagId } from '../data/misconceptionTags';

/** THE FOURTEEN GROUPS (PLAN WO-STORY-MATRIX-01, the regions table): the
 *  story (plans, the opening's story, the cause chain), the name (the opening,
 *  the book, a transposition), structure and pieces, the verdict; danger,
 *  their side, not yet / prevention; the move, the choices, the line; tactics
 *  on the board, endgame technique, concepts and nuggets; the habit. */
export type FactGroup =
  | 'story' | 'name' | 'structure' | 'verdict'
  | 'danger' | 'theirSide' | 'notYet'
  | 'move' | 'choices' | 'line'
  | 'tactics' | 'technique' | 'concepts'
  | 'habit' | 'bait' | 'setup'
  /** The move's GRADE and what it cost — seat-aware (`GROUP_STEP`). */
  | 'grade';

/** Whose move or plan a fact is about. */
export type FactSeat = 'student' | 'opponent';

/** WHERE EACH GROUP IS SAID IN THE THOUGHT. The five knowledge-and-story
 *  groups share the board step until the matrix splits it (Phase 2); `move` is
 *  what a move changed, so it is the student's step on their move and theirs
 *  on the opponent's. Every group answers. */
export const GROUP_STEP: Record<FactGroup, (seat: FactSeat) => ThoughtStep> = {
  danger: () => 'danger',
  name: () => 'name',
  move: (seat) => (seat === 'student' ? 'yours' : 'theirs'),
  theirSide: () => 'theirs',
  choices: () => 'choices',
  notYet: () => 'notYet',
  line: () => 'line',
  story: () => 'board',
  structure: () => 'board',
  tactics: () => 'board',
  technique: () => 'board',
  concepts: () => 'board',
  verdict: () => 'verdict',
  habit: () => 'habit',
  // 🔴 THE GRADE OF THEIR MOVE IS A VERDICT; THE GRADE OF YOURS IS THE LESSON
  // (Danya bench, game 1, 2026-12-03). `quality` sat in the `move` group, so
  // its step was `yours`/`theirs` — 2nd and 3rd of ten — and inside that step
  // `FACET_RANK.quality` is 95, second only to `principle`. On the student's
  // own move that is harmless: the move's other facts outrank it in the same
  // step, and Review already says "You're now threatening Nde2" before "Your
  // Nc3 was a mistake". On THEIR move the step holds almost nothing else, so
  // the grade won it and Review OPENED with the cost. Measured on his own
  // speedrun game: 5 of the 23 notes he teaches (13 Bd3, 15 Qb3, 19 Be3,
  // 23 Bd2, 33 Rc1 — every one an opponent move) opened "Their Bd3 was an
  // inaccuracy, costing about half a point" where the lesson composer opened
  // with the chess, and his own lead idea on all five is theory / attack /
  // centre / defend / line. That is nearly the whole 23-point gap between the
  // two composers on his lead idea (Review 41%, the lesson 64%).
  //
  // He grades their moves — "Bd3 is not the engine's move either" — AFTER the
  // chess, which is what step 8 of the one order means.
  //
  // IT IS A SEAT RULE, NOT A KIND MOVE, and that was measured too: `quality`
  // is also the kind of Learn's `mistake`, `drawback` and `strongChoice`
  // lanes, so grouping the KIND under `verdict` reshuffled Learn's own slip
  // turn (its one-reason-a-move claim is keyed on the move's step, and the
  // strong-choice line carries the move's reason in its words). The seat is
  // the axis the evidence actually names.
  grade: (seat) => (seat === 'student' ? 'yours' : 'verdict'),
  // The bait is a line the student's move set up: said where a line is.
  bait: () => 'line',
  // A tactic one quiet move sets up: a board fact about the move to come.
  setup: () => 'board',
};

/** THE LESSON COMPOSER'S OWN KINDS — the facts `moveThoughtFacts` hands the
 *  one composer that the door's vocabulary (`FactKind`: Review's facets and
 *  the live clauses) has no name for: one per briefing aspect, the mate, the
 *  board teacher, the deep fact, the answer to their last move, the trip and
 *  the stop. They join the deciding door's tables (role, layer, proof, tie
 *  order) in the step that first hands a lesson fact to that door (Review's
 *  thought facts, P1-6d), with their first reader — never as rows nothing
 *  reads. Until then the door takes only facts of its own vocabulary
 *  (`coachDecider.DoorFact`). */
export type LessonFactKind = AspectKind | 'checkmate' | 'board-teacher' | 'deep-fact' | 'binding' | 'route' | 'stop'
  /** THE MOVE'S SECOND JOB (M-TWO-JOBS): a fact the composer says behind its
   *  step's lead, so the move is heard doing two things at once ("It also
   *  hits their bishop on b4"). Made by the composer from the fact it admits,
   *  never by a producer (`thoughtComposer.composeThought`). */
  | 'two-jobs'
  /** Opening theory, calculated (`openingTheory.ts`). */
  | 'book-standing' | 'book-alternatives' | 'book-reply' | 'book-score';

/** The one vocabulary of fact kinds: the door's and the lesson composer's. */
export type CoachFactKind = FactKind | LessonFactKind;

/** THE GROUP OF EVERY KIND. Exhaustive: a new kind fails to compile until it
 *  is placed. */
export const FACT_GROUP: Record<CoachFactKind, FactGroup> = {
  // ── danger: what is attacked on the board right now ──
  threat: 'danger', 'must-defend': 'danger',
  // ── the name: the opening, a transposition, this position before ──
  opening: 'name', 'last-here': 'name', equivalence: 'name',
  // ── the move: what it changed ──
  principle: 'move', quality: 'grade', praise: 'move', move: 'move', trade: 'move', forced: 'move', sac: 'move',
  'sac-why': 'move', does: 'move', note: 'move', held: 'move', rule: 'move', stopped: 'move', point: 'move',
  'move-job': 'move', fundamental: 'move',
  // ── their side: what their move or plan is after ──
  'opp-dev': 'theirSide', 'opp-target': 'theirSide', 'their-cost': 'theirSide', 'their-read': 'theirSide',
  'opponent-intent': 'theirSide', 'opponent-leans': 'theirSide',
  // ── the choices: the moves you'd weigh and why each falls short ──
  refuted: 'choices', bluff: 'choices', contrast: 'choices', 'capture-choice': 'choices', kick: 'choices',
  deliberation: 'choices', 'key-moment': 'choices', 'stop-flaw': 'choices',
  // ── not yet, first this — and prevention ──
  timing: 'notYet', 'prevent-test': 'notYet', 'not-yet': 'notYet',
  // ── the line played out ──
  consequence: 'line', line: 'line',
  // ── the story: plans, the opening's story ──
  'plan-now': 'story', 'plan-worst-piece': 'story', 'plan-race': 'story', 'plan-arc': 'story', 'plan-middlegame': 'story',
  'plan-line': 'story', 'structure-plan': 'story', 'student-leans': 'story',
  // The opening's story, each beat by what it is about: the price the
  // student's move paid is the move's (said with its verdict, OS-3
  // 2026-10-19), their system is their side, the rest is the story.
  'opening-cost': 'move', 'opening-theirs': 'theirSide', 'opening-story': 'story',
  // BENCH-PLACED (WO-STORY-MATRIX-01 P1-4): the plan's group definitions
  // leave two candidates for each of these — the crossroads ahead of the
  // student's move (choices / the name) and the priority before it (choices
  // / the habit). The Danya bench scored both placements alike (2026-10-31,
  // on the ~half of his notes read so far: the priority fires on 6 of 459
  // sampled notes and his idea is said on 2 of the 4 that carry one, either
  // way; the fork's step moves only its order, which the bench does not
  // score), so each stays where it is about the move to come: the choices.
  'opening-fork': 'choices',
  priority: 'choices',
  // ── structure and pieces ──
  structure: 'structure', passer: 'structure', badbishop: 'structure', worst: 'structure', minority: 'structure',
  complex: 'structure', king: 'structure', rook7: 'structure', judgement: 'structure', 'hole-access': 'structure',
  // ── tactics on the board ──
  tactic: 'tactics', loose: 'tactics', count: 'tactics', royal: 'tactics', trapped: 'tactics', 'king-read': 'tactics',
  'latent-danger': 'tactics',
  // ── a tactic one quiet move sets up (moment 3, WO-COACH-NEXT-TO-YOU-01) ──
  'latent-chance': 'setup',
  // ── endgame technique ──
  endgame: 'technique', technique: 'technique',
  // ── concepts and nuggets ──
  stock: 'concepts', 'trade-idea': 'concepts', 'defence-idea': 'concepts', nugget: 'concepts', 'attack-pattern': 'concepts',
  concept: 'concepts', 'speedrun-read': 'concepts',
  // ── the verdict ──
  eval: 'verdict', delta: 'verdict', verdict: 'verdict', 'game-end': 'verdict', murky: 'verdict', status: 'verdict', convert: 'verdict',
  // 🔴 THE GRADE IS A VERDICT, NOT A JOB OF THE MOVE (Danya bench, game 1,
  // 2026-12-03). `quality` ("an inaccuracy, costing about half a point") and
  // `praise` ("a great move") sat in the `move` group, so their step was
  // `yours`/`theirs` — 2nd and 3rd of ten — and inside that step
  // `FACET_RANK.quality` is 95, second only to `principle`. Review therefore
  // OPENED every graded move with its grade. Measured on his own speedrun
  // game: on 5 of the 23 notes he teaches (13 Bd3, 15 Qb3, 19 Be3, 23 Bd2,
  // 33 Rc1 — every one an opponent move) Review led with the cost while the
  // lesson composer led with the chess, and his own lead idea there is
  // theory / attack / centre / defend / line, never the grade. That one
  // misplacement is nearly the whole 23-point gap between the two composers
  // on his lead idea (Review 41%, the lesson 64%).
  // He grades moves — "Bd3 is not the engine's move either" — but he grades
  // them AFTER the chess, which is what step 8 of the one order means.
  // ── the habit ──
  method: 'habit', how: 'habit', 'their-habit': 'habit', 'your-habit': 'habit',
  // ── the lesson composer's kinds: what a move changed ──
  'aspect-threat': 'move', 'aspect-wins': 'move', 'aspect-trade': 'move', 'aspect-least-loss': 'move',
  'aspect-tactic-lands': 'move', 'aspect-tactic-set-up': 'move', 'aspect-check': 'move', 'aspect-promotes': 'move',
  'aspect-opens-king': 'move', 'aspect-outpost': 'move', 'aspect-passer': 'move', 'aspect-passer-handed': 'move',
  'aspect-opens-file': 'move', 'aspect-their-weakness': 'move', 'aspect-own-weakness': 'move', 'aspect-own-king-cover': 'move',
  checkmate: 'move', 'board-teacher': 'move', 'deep-fact': 'move', binding: 'move', route: 'move', stop: 'move',
  // The move's second job is what the move changed, said behind the first.
  'two-jobs': 'move',
  // Opening theory, calculated: what masters play here is about the move.
  // The move's standing is said with the move; the other main moves are the
  // choices, the masters' reply is the line, the score is the verdict — his
  // order, each in its step (a book line filed with the move named the move
  // twice: "You played c3: it isn't the only main move … Your c3 prepares d4").
  'book-standing': 'move', 'book-alternatives': 'choices', 'book-reply': 'line', 'book-score': 'verdict',
  // ── the teaching moves' own kinds (2026-11-05), each in the group of the
  // kind it came from: the reply tree a line played out; the move order "not
  // yet, first this"; castling the story's plan; the move most players play
  // and the trap ahead the choices; the false alarm, the exception and
  // push-or-hold the move (they were Learn's `rule` facts) ──
  'reply-tree': 'line', 'move-order': 'notYet', castling: 'story', 'common-wrong': 'choices', 'trap-ahead': 'choices',
  // The bait (WO-COACH-NEXT-TO-YOU-01 C4): a trap the student's sound move set —
  // its own group, so its moment is the bait.
  'trap-set': 'bait',
  'false-alarm': 'move', 'rule-exception': 'move', 'push-or-hold': 'move',
  // The habits that are teaching moves of their own close the turn like any habit.
  'opp-think': 'habit', 'forcing-scan': 'habit',
  // ── the teaching moves' new computers (2026-11-05): the break is what the
  // move changed ──
  'pawn-break': 'move',
  // Opposite-coloured bishops are the structure of the board from here.
  'opposite-bishops': 'structure',
  // The composer's two new computers (2026-11-12): the plan's next steps and
  // what pays for a material deficit.
  'plan-steps': 'story',
  'compensation': 'structure',
  // ── the teaching moves' own kinds, round 2, each in the group of the kind
  // it came from: the speed-run reads the concepts, their idea's condition
  // their side, the behaviours the story ──
  provoke: 'concepts', tension: 'concepts', trigger: 'concepts', 'their-trigger': 'theirSide',
  space: 'story', wishlist: 'story',
};

/** Is this string a kind of the one vocabulary? (A Learn fact carries its
 *  producer's kind as a string; an unknown one falls back to its lane's.) */
export function isCoachFactKind(kind: string): kind is CoachFactKind {
  return Object.prototype.hasOwnProperty.call(FACT_GROUP, kind);
}

/** The step a fact of this kind is said in, for this seat. */
export function stepOf(kind: CoachFactKind, seat: FactSeat): ThoughtStep {
  return GROUP_STEP[FACT_GROUP[kind]](seat);
}

/** A fact's place, from its kind: the group read from `FACT_GROUP`, the step
 *  derived — the one way a producer fills them. */
export function placeFact(kind: CoachFactKind, seat: FactSeat): { kind: CoachFactKind; group: FactGroup; step: ThoughtStep } {
  const group = FACT_GROUP[kind];
  return { kind, group, step: GROUP_STEP[group](seat) };
}

/** WHY A FACT OF THIS GROUP HAS NO GAP when its computer measured none
 *  (WO-STORY-MATRIX-01 P1-10, stakes.md §6): a name rides on nothing, the habit
 *  closes the turn, the verdict reports the state, and every other fact is
 *  unmeasured until its gap is threaded in. One table, so a fact never carries
 *  a bare null. */
const GROUP_NO_STAKES: Record<FactGroup, NoStakes> = {
  name: NO_STAKES.identity, habit: NO_STAKES.closes, verdict: NO_STAKES.state,
  story: NO_STAKES.unmeasured, structure: NO_STAKES.unmeasured, danger: NO_STAKES.unmeasured, theirSide: NO_STAKES.unmeasured,
  notYet: NO_STAKES.unmeasured, move: NO_STAKES.unmeasured, choices: NO_STAKES.unmeasured, line: NO_STAKES.unmeasured,
  tactics: NO_STAKES.unmeasured, technique: NO_STAKES.unmeasured, concepts: NO_STAKES.unmeasured, bait: NO_STAKES.unmeasured,
  setup: NO_STAKES.unmeasured,
  // A grade carries the cost its computer measured; with none it reports the
  // state the move left, as the verdict it is does.
  grade: NO_STAKES.state,
};
/** A fact's stakes: its computer's gap (or a reason it already recorded), or
 *  its group's reason for none. */
export function stakesOf(kind: CoachFactKind, measured: Stakes | null | undefined): Stakes {
  return measured ?? GROUP_NO_STAKES[FACT_GROUP[kind]];
}

/** A computer that hands the one composer facts: where it lives and what it
 *  says. */
interface CatalogRow {
  /** The file it is exported from, under `src/`. */
  file: string;
  /** What it computes, in one line. */
  says: string;
}

/** THE CATALOG OF COMPUTERS (PLAN item 2): one row per computer that emits a
 *  `CoachFact`, keyed by the function's own name. A new computer fails to
 *  compile until it has a row; `coachFact.test.ts` holds every row to an
 *  export of that name in that file. Today the lesson composer's nine, the
 *  board registry's (P1-6a) and Learn's board teaching (P1-6b); the rest join
 *  as their producers emit `CoachFact` (P1-6c–e). */
export const COMPUTER_CATALOG = {
  moveAspects: { file: 'services/reviewMoveBriefing.ts', says: 'what a move does on the board: the threat, the material, the trade, the tactic, the check, the promotion, the king cover, the structure made or conceded' },
  moveJob: { file: 'services/bookMoveWhy.ts', says: 'the job a move does against the board before it, from the speaker\'s seat' },
  computeMoveFundamentals: { file: 'services/moveFundamentals.ts', says: 'the fundamentals a move serves: develop, castle, centre, outpost, open file, passer, luft' },
  buildReviewMoveTeachingFact: { file: 'services/reviewMoveTeaching.ts', says: 'the move\'s idea on the board, the board teacher' },
  deepFact: { file: 'services/threeFacts.ts', says: 'what the move made possible down the line that follows' },
  bindingFact: { file: 'services/threeFacts.ts', says: 'what their last move aimed at, and how this move meets it' },
  theirTarget: { file: 'services/threeFacts.ts', says: 'what their move newly aims at among your pieces, said on their move when your reply does not answer it' },
  pieceRoute: { file: 'services/pieceRoute.ts', says: 'the trip the moved piece takes down the line that follows' },
  explainTemptingCapture: { file: 'services/reviewTeachingPoints.ts', says: 'the most tempting capture the mover leaves alone, and why it fails: it loses material, opens a file at the mover\'s own king, or the capturer is trapped' },
  threatPurpose: { file: 'services/threatPurpose.ts', says: 'what a threat is really for: its first move looks aimed at one piece, the decisive line wins another, mates, or trades into a won ending, either seat' },
  itineraryAt: { file: 'services/reviewPieceItinerary.ts', says: 'the journey a minor piece took in the game to the square it just reached (f3–d2–c4), either seat' },
  pieceOutFirst: { file: 'services/pieceOutFirst.ts', says: 'a bishop or queen brought out before its own pawn push closes its road (…Bf5 before …e6)' },
  lineCut: { file: 'services/lineCut.ts', says: "a queen, rook or bishop of the mover's whose line the moved piece now blocks — a centre square, a guard or an attack lost" },
  lineTradeOff: { file: 'services/lineTradeOff.ts', says: "in the engine's best line on the board, the mover's first move meets the other side's next piece the moment it lands on a square hitting one of the mover's pawns (one of two or more attackers), and takes it for a piece of the same worth (mirror PmStO-m1Eu4 #73)" },
  structureStats: { file: 'services/structureStats.ts', says: 'counts from the master-game sample (src/data/structure-stats.json): a piece on a square the named structure\'s master games rarely put it on (with the piece that usually stands there, or the pawn that usually covers it), where a shape\'s full structure usually comes from, how often the d5 knight sacrifice comes by the c-pawn, and how often a Sicilian sideline still reaches the open trade (mirror PmStO-m1Eu4 #33 #30 #59 #229 #2)' },
  altMoveRoads: { file: 'services/altMoveRoads.ts', says: "at a book board, the student's other main move (20% or more of master games) and the openings the masters' answers to it lead into, named by the opening table, with the shares; and inside a road, the student's later choice that names the system (mirror PmStO-m1Eu4 #3, #0)" },
  queenFirstStep: { file: 'services/queenFirstStep.ts', says: "a queen's first step off its home square to a square no enemy piece hits: the home square it clears for a rook of its own and the file it leaves where an enemy rook stands (mirror PmStO-m1Eu4 #44; never called development)" },
  pieceCage: { file: 'services/pieceCage.ts', says: "the move takes the squares a knight of the other side needs: it is left one safe square or none (Danya: 'the knight can only shuttle between b6 and a8')" },
  opensCheck: { file: 'services/opensCheck.ts', says: "the moved piece stepped off a line and opened a check for a queen, rook or bishop behind it, a check the mover then gives within two moves" },
  captureOrder: { file: 'services/captureOrder.ts', says: "two pieces to take: the capture with check first, so the other cannot get away — the reads say the other first costs a pawn or more" },
  knightSquareTaken: { file: 'services/knightSquareTaken.ts', says: "a c- or f-pawn pushed onto its knight's natural square while the knight is still at home, in a move that cost an inaccuracy or more" },
  namedStructureFormed: { file: 'services/namedStructure.ts', says: 'the move creates a named pawn structure (Carlsbad, French chain, KID chain, Maróczy, Stonewall, Hedgehog, Benoni, Scheveningen), said with both sides\' plans' },
  orderByThreat: { file: 'services/orderByThreat.ts', says: "the mover's next move in the line, played first, would let the other side pin, fork or kick a piece this order keeps safe" },
  preparedOrder: { file: 'services/preparedOrder.ts', says: 'the order that prepared the move: the bishop came out before the pawn chain closed, or the square the piece drops back to was made by an own pawn earlier in the game' },
  guardThinned: { file: 'services/guardThinned.ts', says: 'the move takes its guard off a unit of its own: a piece left with one guard or none after a pawn step, or an attacked unit left with only its king to guard it' },
  nextInEveryLine: { file: 'services/nextInEveryLine.ts', says: "the same move of the mover follows each of the other side's top answers in the engine's lines: the plan on the board, whatever they answer" },
  rookBlocksPasser: { file: 'services/rookBlocksPasser.ts', says: "a rook stands on its own passed pawn's file in front of it, in the pawn's path" },
  shieldAim: { file: 'services/shieldAim.ts', says: "two pieces aimed at a pawn beside the other king, one through the side's own piece (an x-ray that opens when it moves)" },
  boxedPiece: { file: 'services/boxedPiece.ts', says: 'a pawn hits a knight or bishop and every square it can go to is covered, so it is almost trapped' },
  stopsBreak: { file: 'services/moveStops.ts', says: "the move makes the pawn break the other side plays in master games from here lose material, or takes it away" },
  preparesBreakClause: { file: 'services/mastersPlanRead.ts', says: "the move covers the square of its side's masters' break: it prepares the break, with how often masters push it from here" },
  onlyMove: { file: 'services/thoughtReads.ts', says: "the move played is the only one that holds: the engine's next best gives up at least the only-move gap" },
  moveStops: { file: 'services/moveStops.ts', says: "the opponent's useful moves (a pin, a kick, a fork, a safe check) a move takes away" },
  openingTheoryFacts: { file: 'services/openingTheory.ts', says: "opening theory, calculated from the masters' games: the main move, the other tries and their aims, the reply, the score" },
  inBetweenMove: { file: 'services/inBetweenMove.ts', says: 'not yet, first this: a forcing move before the capture that is still there after; and the attacked piece (not lost) that takes or checks first instead of retreating; and the quiet check with one or two answers thrown in before the best move, which still comes' },
  findProphylaxis: { file: 'services/prophylaxis.ts', says: 'the other side\'s wanted pin, kick or fork, and the move that stops it' },
  // The weighing as a choices fact — handed to the composer by the Danya
  // bench's `thought` variant today; the lesson reads it in P1-9.
  // THE BOARD REGISTRY'S COMPUTERS (P1-6a): every `BOARD_COMPUTERS` read is a
  // fact made by one of these, named on its registry row.
  findPinBreaks: { file: 'services/pinBreak.ts', says: 'a pinned piece that walks out of the pin with tempo — the student\'s resource, or their piece the student pins' },
  findXrays: { file: 'services/positionReadingService.ts', says: 'the piece maneuvers a board offers: an x-ray through a piece, a knight\'s route to an outpost, a rook lift, a fianchetto, a blockade of a passer' },
  findEnablingMove: { file: 'services/enablingMove.ts', says: 'why the engine\'s line plays A first: A clears the road its next piece move needs' },
  newTiedDefender: { file: 'services/tiedDefender.ts', says: 'their guard the student\'s move tied down, still tied after their reply' },
  obligationLifted: { file: 'services/obligationLifted.ts', says: 'their move took an attacker off a piece the student had to look after' },
  openingStoryAt: { file: 'services/openingStory.ts', says: 'the opening\'s story from master games: the fork, what it is, the choice and its price, their setup, the coming game and its key break' },
  openingSlip: { file: 'services/openingSlip.ts', says: 'the student left the book: the move order, the wrong square or a different line, said only when it changes a tactic or the book square has a job' },
  countWarning: { file: 'services/countMethod.ts', says: 'count before you take, at the student\'s turn: a capture their pieces outnumber' },
  oppositeWingsRace: { file: 'services/planRace.ts', says: 'kings castled on opposite wings: whose pawn storm lands first' },
  countMethod: { file: 'services/countMethod.ts', says: 'count before you take: the student\'s move took or stood on a square their pieces outnumber' },
  buildPriorityFirst: { file: 'services/playCommentary.ts', says: 'the priority before the move: the engine\'s best move aims at a weak pawn' },
  lastTimeHere: { file: 'services/lastTimeHere.ts', says: 'the student\'s own costly departure from this position in another game' },
  findQueenGrabTraps: { file: 'services/queenGrabTrap.ts', says: 'a capture that looks free and leaves the queen with no safe square' },
  trappedOnBoard: { file: 'services/reviewTeachingPoints.ts', says: 'the student\'s queen or rook attacked with no safe square' },
  provenThreatLine: { file: 'services/threatProof.ts', says: 'a threat warning with the cost it claims proven on the board' },
  studentMoveStructure: { file: 'services/structureReads.ts', says: 'the structural judgements of the student\'s move' },
  theirMoveStructure: { file: 'services/structureReads.ts', says: 'what their move did to the student\'s structure and squares' },
  boardStructure: { file: 'services/structureReads.ts', says: 'the standing structural facts, the student to move' },
  linesStructure: { file: 'services/structureReads.ts', says: 'the plan choices off the student\'s MultiPV' },
  planThreadTurn: { file: 'services/planThread.ts', says: 'the student\'s plan carried across moves: its stop proven off their move, then the next plan' },
  geometryReads: { file: 'services/tacticGeometry.ts', says: 'the line tactics: interference, clearance, decoy and deflection, discoveries, in-between moves, interposition, the loaded line' },
  // LEARN'S BOARD TEACHING (P1-6b): every fact `learnBoardTeaching` and
  // `orderTeaching` hand the page — and Review the rules among them — made by
  // one of these, named on the fact.
  recaptureChoice: { file: 'services/recaptureChoice.ts', says: 'which piece takes back, and why, against the other recapture' },
  mateLine: { file: 'services/lineCalc.ts', says: 'the mate the move\'s engine line forces, said to the mate' },
  lineWins: { file: 'services/lineCalc.ts', says: 'the material the move\'s engine line wins, said to where it lands' },
  kneeJerk: { file: 'services/kneeJerk.ts', says: 'the reflex recapture that cost: something stronger came first' },
  strongChoice: { file: 'services/strongChoice.ts', says: 'what strong players choose in this exact position, from real games' },
  fileClaimed: { file: 'services/planRace.ts', says: 'the open file both sides wanted, taken by the student\'s rook' },
  blunderCheck: { file: 'services/safetyHabits.ts', says: 'the piece the move left that they simply took, and the habit that catches it' },
  autopilotGuard: { file: 'services/safetyHabits.ts', says: 'the popular move here cost: the moment to stop and check' },
  keepPressing: { file: 'services/safetyHabits.ts', says: 'winning, and a slow move gave them time: keep forcing' },
  spareTempoWasted: { file: 'services/endgamePawnReads.ts', says: 'a spare pawn tempo spent before the pawn ending needed it' },
  pawnEndingTrade: { file: 'services/endgamePawnReads.ts', says: 'the trade into a pawn ending, counted first' },
  outsidePasserDecoy: { file: 'services/endgamePawnReads.ts', says: 'with only kings and pawns left, the outside passer is a decoy' },
  kingCourse: { file: 'services/endgamePawnReads.ts', says: 'in a king-and-pawn ending, the king\'s target is the weak pawn, not the centre' },
  tradeJudgement: { file: 'services/tradeJudgement.ts', says: 'the trade just made: a good or a bad deal, and why' },
  readTiming: { file: 'services/moveTiming.ts', says: 'why the move works now and did not a move earlier' },
  kingAttack: { file: 'services/kingAttack.ts', says: 'what the move adds to the attack on their king' },
  ruleException: { file: 'services/ruleException.ts', says: 'a beginner\'s rule the move breaks, and why it is right here' },
  falseAlarm: { file: 'services/falseAlarm.ts', says: 'a threat of theirs the student\'s move rightly ignored, and what answers it' },
  pushOrHold: { file: 'services/pushOrHold.ts', says: 'whether this ending is worth pressing or holding, by its type' },
  theirMoveCost: { file: 'services/theirMoveCost.ts', says: 'what the opponent\'s move cost them that the student can use' },
  counterThreat: { file: 'services/counterThreat.ts', says: 'a threat answered with a bigger one: the piece left, the bigger piece hit, the line that punishes taking it' },
  playedConcept: { file: 'services/playedConcept.ts', says: 'the concept a move just played, for either side: a fork, a pin, a discovered attack' },
  tempoCount: { file: 'services/tempoCount.ts', says: 'their piece keeps moving in the opening while the student develops, counted' },
  stalemateWatch: { file: 'services/stalemateWatch.ts', says: 'winning, and one of the student\'s moves would stalemate them' },
  checkMethod: { file: 'services/checkMethod.ts', says: 'in check, and the king move is not the best answer: the three ways to meet check' },
  planChoice: { file: 'services/planChooser.ts', says: 'the engine\'s two best lines carry different plans for the student' },
  criticalMomentFound: { file: 'services/criticalMoment.ts', says: 'at a real decision moment, the student found one of the only moves that held' },
  readZugzwang: { file: 'services/zugzwang.ts', says: 'zugzwang at the student\'s turn, from the tablebase' },
  tradeLedger: { file: 'services/tempoCount.ts', says: 'the trade counted in moves: their recapturing piece had already moved, or their much-moved piece went' },
  notYetPlayed: { file: 'services/notYetPlayed.ts', says: 'development first: the piece that would hit the pawn has not come out yet' },
  heldResource: { file: 'services/holdResource.ts', says: 'a pin or check kept in hand until their knight develops into it' },
  captureChoice: { file: 'services/captureChoice.ts', says: 'which pawn capture: the other one hands their knight a square for good' },
  kickAfterRecapture: { file: 'services/kickMap.ts', says: 'the capture dragged their piece onto a square a pawn kicks it from, and where it can land' },
  pawnSquareTaken: { file: 'services/planRace.ts', says: 'both sides wanted one square for a pawn, and the student\'s got there first' },
  patternFails: { file: 'services/patternFails.ts', says: 'a stock shot that looks right and fails on this board, played out' },
  openingEquivalence: { file: 'services/openingEquivalence.ts', says: 'the named opening this board is, with a move each thrown in or the colours reversed' },
  // THE DOORS' ADAPTER (P1-5): every fact a door is handed in its producer's
  // old shape is made here. Its row goes with the last old shape (P1-6), when
  // each of those producers emits CoachFact under its own name.
  // THE POSITION COMPOSER'S COMPUTERS (P1-6c): every fact `computePositionFacts`
  // hands its door is made by one of these, named at the site that makes it.
  statusBandChange: { file: 'services/statusBand.ts', says: 'the game\'s standing crossed a band since the last read: better, level, worse, winning, lost' },
  buildDeliberation: { file: 'services/deliberation.ts', says: 'the moves the student would weigh here and why each falls short, then the move' },
  detectTradeCreatesPin: { file: 'services/latentDanger.ts', says: 'a trade the student is about to make lines their own pieces up for a pin or skewer' },
  detectLatentDanger: { file: 'services/latentDanger.ts', says: 'two of the student\'s pieces share a line their piece can reach: a pin in waiting' },
  pawnHit: { file: 'services/trappedPiece.ts', says: 'a pawn move that leaves one of their pieces no safe square, its line taking that piece' },
  detectLatentFork: { file: 'services/latentFork.ts', says: 'a fork one move away, for either side' },
  detectSetUpChance: { file: 'services/setUpChance.ts', says: 'a tactic the student can set up with one quiet move: a sound engine line that wins or mates a move or two later, every motif the one classifier names, or a pin on their king or queen' },
  detectKingExposure: { file: 'services/kingSafety.ts', says: 'a castled king with a broken shelter and real attackers on it' },
  computeMustDefend: { file: 'services/threatOut.ts', says: 'what the opponent threatens now, read by letting them move twice' },
  detectBluff: { file: 'services/bluffDetector.ts', says: 'their threat that does not work, and the move that shows it' },
  refutedFromFan: { file: 'services/refutedAlternativeCore.ts', says: 'the move most players choose here, what it costs and the line that punishes it' },
  decisiveReason: { file: 'services/decisiveReason.ts', says: 'THE reason a move is best: what accounts for the gap to the next-best move, and that gap' },
  principleLine: { file: 'services/moveFundamentals.ts', says: 'the opening rule the student\'s clean move kept' },
  principleContrastLine: { file: 'services/moveFundamentals.ts', says: 'the rule the engine\'s move kept where the student\'s clean move kept none' },
  threatStoppedBy: { file: 'services/opponentMovePurpose.ts', says: 'their reply took the student\'s threat off the board' },
  trickSidestepped: { file: 'services/forkTrick.ts', says: 'a move that stepped out of the fork trick, either seat' },
  phaseVerdictLine: { file: 'services/reviewPositionalAssessment.ts', says: 'the balance sheet at a phase change: what each side holds' },
  detectCentralKingDanger: { file: 'services/kingSafety.ts', says: 'an uncastled king in the centre with tension around it' },
  readConversion: { file: 'services/conversionMethod.ts', says: 'the next step converting a won position: the passer to escort, the trade to make' },
  computeImportance: { file: 'services/narrationImportance.ts', says: 'how much this moment earns voice; in a decided game, technique' },
  conceptForBoard: { file: 'services/conceptEngine.ts', says: 'the named concept this board shows: a tactic, a technique, a matchup (queen against a rook or bishop pawn on the seventh: a draw alone, and with other pawns what that pawn alone would give)' },
  pinPressureConcept: { file: 'services/boardTeachConcepts.ts', says: 'a pin of the student\'s with its principle: pile on the pinned piece' },
  guardRemovalConcept: { file: 'services/boardTeachConcepts.ts', says: 'remove the guard: the student\'s capture of the piece guarding another' },
  readCriticalMoment: { file: 'services/criticalMoment.ts', says: 'a moment where one move matters most, for whoever is to move' },
  buildOpponentIntent: { file: 'services/opponentIntent.ts', says: 'what the opponent wants to do next and the squares it aims at' },
  computeLeansOn: { file: 'services/perturbation.ts', says: 'the piece each side leans on most: take it away and the position falls' },
  strategicReason: { file: 'services/moveFundamentals.ts', says: 'the fundamental the student\'s best move serves' },
  structurePlanFact: { file: 'services/nextPlans.ts', says: 'the plan this pawn structure earns, announced or changed' },
  liveMethodBeat: { file: 'services/methodBeat.ts', says: 'the habit that finds this next time, in the present tense' },
  readTrade: { file: 'services/tradeQuality.ts', says: 'what a trade just played did: who it favoured and why' },
  findTradeTarget: { file: 'services/tradeQuality.ts', says: 'the piece of theirs worth trading off now' },
  boardPlanFacts: { file: 'services/boardPlanFacts.ts', says: 'the plans the board earns: development, breaks, files, outposts, the worst piece' },
  readPosition: { file: 'services/positionalRead.ts', says: 'the positional read of the board for both sides' },
  depthClauses: { file: 'services/thinkAloud.ts', says: 'the look ahead: not yet, the tactic, the refutation, the line, the plan race, both seats' },
  exchangeIdeas: { file: 'services/exchangeIdeas.ts', says: 'the trade, defence and conversion ideas, and the principles behind them' },
  // REVIEW'S COMPUTERS (P1-6d): every fact Review's walk weighs is made by
  // one of these, named where it is made.
  plyFactsForMove: { file: 'services/pvPlayback.ts', says: 'what a move did on the board: the piece, the capture, the check' },
  settledExchange: { file: 'services/exchangeLedger.ts', says: 'a capture counted to the end of its trades: what each side won' },
  describeMoveInfluence: { file: 'services/moveInfluence.ts', says: 'the new pressure a move creates: the pieces it now hits' },
  computeBoardDelta: { file: 'services/boardDelta.ts', says: 'the lines a move opened and what it gave up' },
  correctionAgainstHeard: { file: 'services/heardCorrection.ts', says: 'the deeper read correcting the grade heard live' },
  errorWhy: { file: 'services/inaccuracyCall.ts', says: 'what a costly move allowed or missed, with the line that shows it' },
  gambitIdea: { file: 'services/gambitIdea.ts', says: 'a gambit: what the move gives, what comes back along the line that takes it, and whether the engine says it pays' },
  moveThreat: { file: 'services/moveThreat.ts', says: 'what a move threatens two or three moves deep: the null-move line that wins material the board did not offer before' },
  allowedClause: { file: 'services/costReason.ts', says: 'what a costly move allows: the punishing line, from the student\'s seat' },
  tacticInvariant: { file: 'services/conceptEngine.ts', says: 'the rule a tactic rests on, said where the student missed it' },
  renderFundamentalVerdict: { file: 'services/principleVoice.ts', says: 'the fundamental a move broke and how to keep it' },
  computeMoveFacets: { file: 'services/reviewFullData.ts', says: 'Review\'s own read of a move: the eval bar\'s swing, a piece left loose' },
  detectTactics: { file: 'services/tacticsDetector.ts', says: 'the tactics standing on the board: forks, pins, skewers, discoveries' },
  detectNewThreat: { file: 'services/groundedAnswer.ts', says: 'the new threat a move made' },
  assessPositionalEdge: { file: 'services/reviewPositionalAssessment.ts', says: 'who stands better and why, the positional verdict' },
  describeStructure: { file: 'services/boardStructure.ts', says: 'the pawn structure on the board' },
  enemyKingStuckInCenter: { file: 'services/reviewSacrifice.ts', says: 'their king stuck in the centre with a central file open' },
  findTrappedPiece: { file: 'services/reviewTeachingPoints.ts', says: 'a piece with no safe square, attacked' },
  attackerDefenderCount: { file: 'services/reviewTeachingPoints.ts', says: 'the attackers and defenders counted on a target' },
  royalDefenderTarget: { file: 'services/reviewTeachingPoints.ts', says: 'the piece that guards their king, and the way to remove it' },
  rookOnSeventh: { file: 'services/reviewTeachingPoints.ts', says: 'a rook on the seventh rank' },
  badEnemyBishop: { file: 'services/reviewTeachingPoints.ts', says: 'their bishop hemmed in by its own pawns' },
  pieceWish: { file: 'services/pieceWish.ts', says: 'the student\'s bad or idle piece, the square it wants and why' },
  passedPawnPush: { file: 'services/reviewTeachingPoints.ts', says: 'a passed pawn and its push' },
  findMinorityAttack: { file: 'services/positionReadingService.ts', says: 'a minority attack and the weak pawn it leaves' },
  findColorComplexWeakness: { file: 'services/positionReadingService.ts', says: 'squares of one colour no bishop or pawn can cover' },
  planRaceClause: { file: 'services/planRace.ts', says: 'two plans of one kind, counted to who gets there first' },
  sacrificeCompensation: { file: 'services/reviewSacrifice.ts', says: 'what a sacrifice gets for the material' },
  explainMatingSacMechanism: { file: 'services/reviewForcedSequence.ts', says: 'how a mating sacrifice works' },
  describeSacBreaksKingShield: { file: 'services/reviewSacrifice.ts', says: 'a sacrifice that breaks the king\'s shield' },
  contrastMoves: { file: 'services/moveContrast.ts', says: 'two good moves and the one board-true thing that separates them' },
  kingReadsForBestLine: { file: 'services/kingAttackReads.ts', says: 'the king attack the best line runs' },
  studentMovePoint: { file: 'services/playCommentary.ts', says: 'the point of the student\'s quiet move' },
  intentWithFallback: { file: 'services/movePurpose.ts', says: 'what a move was for: the engine read of its purpose' },
  moveIntent: { file: 'services/moveIntent.ts', says: 'what a move prepares, proven against the null-move reads — with the rule behind it, once a lesson (`intentRule`)' },
  opponentHabits: { file: 'services/thinkAloud.ts', says: 'a habit the opponent keeps showing this game' },
  habitsOf: { file: 'services/thinkAloud.ts', says: 'a habit the student keeps showing this game' },
  readTheirMove: { file: 'services/opponentMoveReads.ts', says: 'what their move did and what it asks' },
  playItAnyway: { file: 'services/opponentMovePurpose.ts', says: 'their threat stopped, and why the student can play the plan anyway' },
  knownAttack: { file: 'services/attackLibrary.ts', says: 'a known attacking pattern on the board' },
  detectForcedMatingSequence: { file: 'services/reviewForcedSequence.ts', says: 'a forced checking run to mate' },
  buildMiddlegameOrientation: { file: 'services/reviewStrategicOrientation.ts', says: 'where the middlegame is going for each side' },
  mastersPlanLine: { file: 'services/theoryComposer.ts', says: 'the plan masters played from this opening' },
  buildOpponentMoveTeaching: { file: 'services/reviewOpponentCommentary.ts', says: 'what their move targets' },
  buildOpponentDevelopmentRead: { file: 'services/reviewOpponentCommentary.ts', says: 'how their development is going' },
  nameEndgamePhase: { file: 'services/reviewMoveTeaching.ts', says: 'the endgame reached, named' },
  openingAnnouncementForGame: { file: 'services/openingAnnouncement.ts', says: 'the opening this game is, named once with what it teaches' },
  askedLineDeparture: { file: 'services/askedLineDeparture.ts', says: 'where the game left the opening line the student asked to play' },
  whatItAsks: { file: 'services/bookMoveWhy.ts', says: 'what their attack on a piece asks the student to do' },
  moveThoughtFacts: { file: 'services/moveThoughtFacts.ts', says: 'the move\'s thought: what it changed, the choices, the line' },
  theirOpeningVerdict: { file: 'services/openingAnnouncement.ts', says: 'what their opening move cost them' },
  whyItEnded: { file: 'services/gameEndReads.ts', says: 'why the game ended: the move that decided it' },
  idlePiece: { file: 'services/gameEndReads.ts', says: 'a piece that sat idle all game' },
  quietDecider: { file: 'services/gameEndReads.ts', says: 'the quiet move that decided the game' },
  exploreInvite: { file: 'services/gameEndReads.ts', says: 'an invitation to explore the line that would have won' },
  murkyRead: { file: 'services/gameEndReads.ts', says: 'a move where the position was too sharp to read cleanly' },
  gameArcSteps: { file: 'services/lookaheadPlan.ts', says: 'the game\'s plan arc: plans announced, carried and changed' },
  renderThesis: { file: 'services/teachingSelector.ts', says: 'the game\'s thesis at a phase change: where it turned and why' },
  speakDeepestLookahead: { file: 'services/liveTacticsContext.ts', says: 'the deepest computed foresight: the line that lands furthest ahead' },
  structureNamingLine: { file: 'services/learnBoardTeaching.ts', says: 'the pawn structure the game has reached, named with what it asks' },
  pieceQualityLines: { file: 'services/pieceValueRead.ts', says: 'a piece the engine values far above or below its count — the good and the bad piece' },
  opponentGapClause: { file: 'services/opponentGap.ts', says: 'the chance their move left open for the student' },
  buildRejectedTempting: { file: 'services/playCommentary.ts', says: 'the tempting move ruled out, and the reply that refutes it' },
  characterTurn: { file: 'services/positionCharacter.ts', says: 'the position\'s character changing — quiet to sharp, sharp to conversion' },
  buildCausalChain: { file: 'services/causalChain.ts', says: 'a cross-move cause: the earlier move that left the piece loose' },
  threatAnswer: { file: 'services/threatAnswer.ts', says: 'what the engine\'s best move does about the threat just named — take, step out, kick, block, guard, or it can wait' },
  payoffFor: { file: 'services/learnBoardTeaching.ts', says: 'the payoff of a plan the game announced, landed by this move' },
  openingBreak: { file: 'services/gameStory.ts', says: 'the opening\'s key pawn break, from the game\'s story' },
  backwardLook: { file: 'services/backwardLook.ts', says: 'what the move just played allowed, and the better move that was past' },
  mistakeTurnLine: { file: 'services/mistakeTurnLine.ts', says: 'the habit that catches the mistake next time' },
  learnFundamentalVerdict: { file: 'services/learnFundamentalNarration.ts', says: 'the fundamental behind a slip and how to keep it' },
  studentMovePointFact: { file: 'services/playCommentary.ts', says: 'what the student\'s move does on the board' },
  moveOrder: { file: 'services/moveOrder.ts', says: 'the move order: the move that had to come first' },
  learnMoveReason: { file: 'services/learnBoardTeaching.ts', says: 'the engine-read reason for a move: what it prepares or stops' },
  kingPawnUnderFire: { file: 'services/learnBoardTeaching.ts', says: 'a pawn beside the student\'s king the opponent can win' },
  cheaperAttackerHit: { file: 'services/learnBoardTeaching.ts', says: 'a piece of the student\'s attacked by a cheaper one, with no capture that answers it' },
  gambitPoint: { file: 'services/learnBoardTeaching.ts', says: 'what a gambit they accepted bought: a passed pawn, a file for a rook, or time' },
  detectImmediateTactics: { file: 'services/liveTacticsContext.ts', says: 'the tactics standing on the live board for either side, no line needed' },
  detectHangingPieces: { file: 'services/liveTacticsContext.ts', says: 'the pieces left en prise on the live board' },
  scanUpcomingTactics: { file: 'services/tacticClassifier.ts', says: 'a tactic that lands later in the engine\'s line' },
  prizeTeaching: { file: 'services/learnBoardTeaching.ts', says: 'a piece of theirs the student can win, said without naming the move' },
  temptingTurnClause: { file: 'services/tacticalRead.ts', says: 'the tempting move ruled out, and what refutes it' },
  uncertaintyClause: { file: 'services/tacticalRead.ts', says: 'the moves that hold equally well, when the read is level' },
  candidateCompareRead: { file: 'services/tacticalRead.ts', says: 'the candidate moves compared by what each decides' },
  stepArc: { file: 'services/planArc.ts', says: 'a step of a plan\'s arc: a plan emerging, advancing or arriving' },
  heldFoundText: { file: 'services/deliberation.ts', says: 'the held move the student found, credited' },
  slipAnswerText: { file: 'services/playCommentary.ts', says: 'the answer to their slip the student found' },
  buildPlayCommentary: { file: 'services/playCommentary.ts', says: 'the computed beat on the live board: a tactic, a threat or the move\'s point' },
  detectBehaviors: { file: 'services/danyaBehaviors.ts', says: 'a board habit worth naming: an outpost, the bishop pair, a pawn break' },
  buildPositionalRead: { file: 'services/positionalRead.ts', says: 'the positional read of the live board: king, plan, files, outposts' },
  castleByHandMove: { file: 'services/kingWalk.ts', says: 'a king that lost castling walked to safety by hand: the plan, the move that clears its route, each step, and the walk done; the plan for the side to move after the other side\'s quiet move (a king stepped up to e2/e7 walks back through f1/f8)' },
  kingFromCentre: { file: 'services/kingWalk.ts', says: 'the rule of thumb on a king walked out of the centre: further from the centre is safer' },
  keptHome: { file: 'services/kingWalk.ts', says: 'a bishop left at home on purpose while the king walks: it blocks the check they can give' },
  kingSquares: { file: 'services/kingWalk.ts', says: 'in check with only king moves: the squares that walk into a forced mate, and the square chosen' },
  knownSlip: { file: 'services/knownSlips.ts', says: 'a move club players really play at this board that the other side punishes — a known mistake, or a trap when it clears the trap bar — and what the punishment wins' },
  ifTheyPlay: { file: 'services/ifTheyPlay.ts', says: 'if they X, you play Y: the replies likely at this level (the human model) and the engine\'s best, each with the answer its own line proves — a recapture, a block, a job, a win or a mate' },
  baitBranch: { file: 'services/ifTheyPlay.ts', says: 'the bait: the student\'s sound move left a reply many players at this level choose that loses material or walks into mate (WO-COACH-NEXT-TO-YOU-01 C4)' },
  temptingRefuted: { file: 'services/weighedMoves.ts', says: 'the natural move a player weighs here that fails, with the engine line that refutes it' },
  temptingOnBoard: { file: 'services/weighedMoves.ts', says: 'before anyone moves: the move a player at this level is drawn to that fails against the engine\'s best, with the line that refutes it' },
  tryLines: { file: 'services/tryLines.ts', says: 'what a move a player weighs leads to, read on the boards of its own engine line (relation try, said "if …"): material won or won back, a strong centre, the bishop pair, a piece left stuck, a double attack and the move that holds both, an unpin, a pawn that guards or readies a lever, a recapture that loses a unit, the guard that saves a try, castling cleared, a knight or heavy piece on its way, a line or square freed, the opening it reaches, the square that turns outpost if a pawn falls, the plan the line leads to, and the engine\'s word on it' },
  whyNotMove: { file: 'services/whyNotMove.ts', says: 'the board\'s own reason a move a player weighs falls short (the reply that kicks it, the piece it shuts in, the file it opens before its king, the square it hands over, the threat that is no threat, the answer to a try that hits a piece), with the engine\'s verdict on it' },
  alsoGood: { file: 'services/weighedMoves.ts', says: 'two moves of the same worth and the one thing the board shows between them' },
  squareChoice: { file: 'services/weighedMoves.ts', says: 'which square for the piece: its other squares a player weighs, and what goes wrong on each' },
  oppositeBishops: { file: 'services/oppositeBishops.ts', says: 'opposite-coloured bishops whatever else is on: with queens or rooks the attacker\'s game (the bishop that hits the other king\'s squares), bishops and pawns the drawish ending' },
  planOfTheBoard: { file: 'services/planOfTheBoard.ts', says: 'the one plan of the board for the side to move, chosen off the engine\'s best line: a piece\'s road, the siege of a weak pawn, a pawn that kicks a piece, the weak pawn fixed and won, the outpost, the passer, the worst piece or the break the line builds to — a goal and a way, never a state' },
  planSteps: { file: 'services/planSteps.ts', says: 'the plan\'s next steps in the engine\'s quiet line: the mover\'s next two or three moves and what ties them (a square they line up on, a break they build to, castling to finish)' },
  evalReading: { file: 'services/reviewMoveBriefing.ts', says: 'the position\'s standing in words when a move changed it (a band change or a real swing): who is better and the board\'s reasons that fit it (verdictWithReasons) — material, the kings, whose pieces are in play, the initiative, a running passer, the bishop pair, space, knight against bishop, a weak pawn under fire' },
  boardJudgements: { file: 'services/boardJudgements.ts', says: 'judgements read off the board on the move that makes them news: a side behind in development whose king sits in the middle (the heavy piece on its file costing it, or the king walk that gives up castling with no time left), the side well ahead with one wing still at home, minor pieces stepping back to the back ranks (more passive), a capture that keeps every pawn healthy, the king kept safe after the piece at its door is kicked, the threatened capture the engine proves decisive, several units hitting the pawns on one wing; castling made hard by a covered crossing square, a king step that gives up castling and leaves the king weak in the centre, a castled king two or more enemy pieces already hit with the engine on their side, a centre king its own pieces guard, castling to the wing the other king sits on, the pawn trade on the board that would open a file, a fianchetto prepared against a guarded pawn on the long diagonal, a bishop its own men block in; queens off, one side\'s pawn structure ruined (three or more isolated or doubled pawns against at most one)' },
  squareReads: { file: 'services/squareReads.ts', says: 'what a square does for a piece and what a pawn move leaves: the own units a minor piece guards from its new square (a modest square, a retreat), the best square of an own knight still at home taken, a square cleared for the next piece, a guarded rim square that eyes a hole, a knight\'s next hop after stepping back, the bishop colour a capture leaves unopposed or the bad bishop it leaves, a pawn left with no pawn guard, an overextended pawn, a chain base relieved; on the board after, a stranded queen, the luft move for a castled king and which pawn makes it, a king left in the middle with pieces at home; on the board after, a knight one hop from a pawn-backed outpost no enemy pawn can ever hit (the outpost to watch, and the pawn a trade there brings onto it), and castling short onto a side whose f-pawn has gone' },
  purposeIdeas: { file: 'services/purposeIdeas.ts', says: 'what a move is for, both seats: the square it clears for the mover\'s next move in a line (a pawn that then guards an attacked unit, a piece that then bears on the enemy king\'s squares), the piece heading on to a square beside the enemy king, a rook, bishop or queen lined up on the enemy queen or king through one or two pieces, a piece stepping out of a pin so the pinned piece is free, the queen leaving home past the opening, an attacker added so a unit is hit as often as guarded and no guard can leave, two forcing moves that each win after the move (engine), a developed minor safe from every knight kick by a pawn, a guard taken over so another guard can leave in the line, and a king step of the fan before that takes the king off the line their best reply pins on; a rook or queen behind its own rook or queen that guards an attacked unit on that line (one more guard from behind)' },
  noRookEntry: { file: 'services/noRookEntry.ts', says: "two minor pieces against a rook, queens off: after a rook move by the rook side, every square of every open file in the minor side's first three ranks is held by the minor side, the engine having the minor side a pawn or more better \u2014 the rooks have no way in, both seats" },
  routePileOn: { file: 'services/routePileOn.ts', says: "a knight or bishop move whose next own move in the engine's line, by the same piece, lands it safely where it hits a unit of theirs another of the mover's units already hits: the route piles on, both seats" },
  fileKeptOpen: { file: 'services/fileKeptOpen.ts', says: "the move sends a knight or bishop elsewhere where the same piece had a move the engine rates the same onto a file the mover's rook can reach in one move (that rook move near the engine's best) to hit a pawn of theirs on the file, the other square standing in the rook's way: the move keeps the file open, both seats" },
  actNow: { file: 'services/actNow.ts', says: "acting at once: on the board before the move, the engine's best is a move whose unit then hits two of the other side's units (a piece among them), every other move at least half a pawn worse; and the move played that costs a pawn by taking away the unit the active try's line takes back with, so the try now drops its piece. Both seats" },
  forkDetour: { file: 'services/forkDetour.ts', says: "a piece move the engine rates near the best whose own line takes the piece round to a square on the line of a square it could reach at once, where going at once loses to a pawn push that hits it and a second piece together: the long way round the fork, both seats" },
  kickWaits: { file: 'services/kickWaits.ts', says: "a pawn kick at one of the other side's pieces that the mover plays next (the engine's follow-up or the game's next move), rated by the engine about the same played first, with the piece still on its square to be hit after the other side's best reply: the move goes first and the kick can wait, both seats" },
  cPawnShut: { file: 'services/cPawnShut.ts', says: "a knight developed to c3 (c6) in front of its own c-pawn while its d-pawn is still at home, with the other side's c- or e-pawn already bearing on d4 (d5): the c3-and-d4 (\u2026c6-and-\u2026d5) pawn centre is off while the knight stays, both seats" },
  habitMoments: { file: 'services/habitMoments.ts', says: 'his rules of thumb on the move they belong to: material just won and what to check, the fork scan before a grab, a threat no better than the quiet move, the centre locked, a piece moved twice with the centre closed, a chain worth its defence, the centre opened for the better-developed side, a king walking out with queens on, the assets to convert, the order of a won ending, the move that wins the most; a move doing two jobs, moves that hang together on one target, what they want next, a sideline met with the move you know, the book running out, a rim pawn for the centre, how much thought the board deserves, a dynamic or a quiet board, a game lost early, the order of a clean win, the key issue after losing material, a slip to play on from, a level game that is no mistake, a toothless stock move, the squeeze, a centralised piece, saving a pawn or playing on, cashing in, which wing to castle, the opening\'s character, an attack that found nothing; a bigger capture than the reflex recapture, a king that only looks in danger, the plain move over the flashy one, a pawn grab against the simple move, the move that opens castling' },
  engineJudgements: { file: 'services/engineJudgements.ts', says: 'his plain judgement words off the engine\'s numbers: a sacrifice dubious or sound, a win under control, the king that is the problem with material level, an attack with no mate in it' },
  choiceWeight: { file: 'services/evalWords.ts', says: 'how much the choice matters before and after the move, off the MultiPV (the decision-weight read beside decisionWeightOf): many good moves, a wide choice of defensive options, which move does not matter, both captures win, a dicey spot, the straightforward win, a losing side that will not go quietly' },
  standingColour: { file: 'services/evalWords.ts', says: 'his finer grade of the standing after a move: crushing (the attack when the queen and another unit hit the ring and cover of the other king), firmly in the driver\'s seat, a very pleasant position, a solid edge under no duress, both sides solid — the engine\'s band split finer, with whether anything is under fire' },
  evalWords: { file: 'services/evalWords.ts', says: 'a move\'s worth in a player\'s words off the engine\'s reads — clearly the best (with the next best and what it gives up), a sound pawn grab, a good retreat or second move of a piece, the simplest capture that keeps a win, the slightly better recapture, an inaccuracy, a mistake, a blunder — the standing it leaves (band, material, endgame), and whether the choice mattered (several moves inside one expected score)' },
  compensation: { file: 'services/compensation.ts', says: 'who is better when one side is down material, and the board\'s reason for it: a development lead, a king left in the middle, the bishop pair, an advanced passed pawn, the initiative in the engine\'s line' },
  emptyCheckAt: { file: 'services/emptyCheck.ts', says: 'a check that cost half a pawn and is answered by a block or a king step: the checking piece has to move again' },
  harmlessPin: { file: 'services/harmlessPin.ts', says: 'a pin the move just made that will not hold: a pawn guards the pinned piece and the engine\'s line ends the pin within two of their moves (castling, a piece between, a pawn kick)' },
  queenNet: { file: 'services/queenNet.ts', says: 'the move takes a safe square from the other side\'s raiding (or attacked) queen and leaves it one safe square or none, each square read by the legal exchange' },
  flexibleMove: { file: 'services/flexibleMove.ts', says: 'of two moves the engine holds near the best, the one that keeps more of the mover\'s important moves open (a minor\'s good squares, a pawn break, a castling side): the move kept what the other would have closed, or closed what the other kept' },
  intoTheirCamp: { file: 'services/intoTheirCamp.ts', says: 'the move gets a piece into their half (by an open or half-open file or a hole) and hits what they cannot keep, puts both rooks on the seventh, lifts or swings a rook toward their king, connects the rooks — or, on move 12, leaves them still cut off, naming the pieces in the way' },
  oppositionTaken: { file: 'services/oppositionRead.ts', says: 'in a king-and-pawn ending, the kings face each other with an odd number of squares between them (direct, distant or diagonal) and the side not to move holds it: whether the other side has a spare pawn move, and the squares the holder\'s king gets after every king step of theirs' },
  zugzwangMade: { file: 'services/zugzwangRead.ts', says: 'the side to move would rather pass: by the engine, its best move scores a result band worse than passing; with no engine read, in a king-and-pawn ending, every move gives up material while passing gives up nothing (mutual when passing would cost the other side)' },
  theoreticalEndingMade: { file: 'services/theoreticalEnding.ts', says: 'a named ending by material and squares — the Lucena (the bridge: the rook to the fourth rank, the king out), the Philidor (the rook on the third rank, then checks from behind), the back-rank defence, the rook-pawn corner and the wrong bishop — with its steps on this board, the engine\'s score agreeing when there is one' },
  raceCountMade: { file: 'services/raceCount.ts', says: 'kings and pawns only: a passed pawn the other king cannot catch by the rule of the square, or two such runners raced with chess.js, pushes only — who queens first, with check, the first queen covering the other road, winning the second queen, or a stalemate' },
  promotionPlayed: { file: 'services/promotionChoice.ts', says: 'which piece a promotion makes: a knight that mates or forks the queen where a queen does neither, or the strongest piece that dodges the stalemate a queen allows (at once, or by a check that offers a piece)' },
  defenderTradeMade: { file: 'services/keyDefender.ts', says: 'the move takes, or puts on the board, an even trade of a piece of the other side that does a job no other piece of theirs does — guards a man that falls without it, covers two squares by their king or two holes in their camp, or stops a passed pawn — said only when the move costs its mover under half a pawn and the engine has the trader at least half a pawn up after it' },
  keyDefenderPlan: { file: 'services/keyDefender.ts', says: 'on the board as it stands, the engine\'s best line takes or offers the trade of their key defender within the trader\'s first three moves, the defender standing still until then and still doing the same job, the trader at least half a pawn up' },
  practicalChance: { file: 'services/practicalChance.ts', says: 'the worse side (a pawn or more down by the engine) plays a sound move that poses a problem the engine\'s lines prove: only one reply keeps the other side\'s edge, a capture that looks free gives it back, or even the best reply\'s line needs four to six moves before it wins material that stays won' },
  fortress: { file: 'services/fortress.ts', says: 'an ending one side is a piece or more down that the engine reads a draw, made by the move, and the board\'s reason: the side ahead has no pawns and one extra minor, or every pawn of the defender\'s stands on the colour the side ahead\'s only bishop never reaches' },
  pawnMajority: { file: 'services/pawnMajority.ts', says: 'a wing majority (more pawns than the other side on the queenside or the kingside, pawns level) made by a trade — both wings when it splits them — crippled by doubled pawns so it can no longer make a passed pawn, given up, or set moving with the queens off, naming the pawn that can become passed' },
  exchangeSacrifice: { file: 'services/exchangeSacrifice.ts', says: 'a rook given for a minor piece (or a minor and a pawn) on purpose, lost by the legal exchange while the engine reads the move as no worse than the best, and what it buys on the board: the minor that guarded their king, their king\'s pawn cover, a passed pawn, their pawns doubled or isolated, their bishop pair, an outpost, more attackers than guards around their king' },
  stalemateTrick: { file: 'services/stalemateWatch.ts', says: 'the side behind leaves the other side a capture that stalemates it: a chance to save the game, or the capture the side ahead must leave alone' },
  bothSaved: { file: 'services/bothSaved.ts', says: 'two of the mover\'s pieces hanging, and the move steps one of them to a square that guards the other, both safe after it by the legal exchange or the engine\'s own replies' },
  perpetualCheck: { file: 'services/repeatingChecks.ts', says: 'a perpetual check, either side\'s: checks the other king cannot run from that come back to the same board — the move that starts it, or the one that leaves the side to move one, said with the draw saving the game when that side is behind' },
  windmill: { file: 'services/repeatingChecks.ts', says: 'a windmill, either side\'s: a piece that checks, steps out with a discovered check from the piece behind it and takes, and comes back, two captures or more the defender cannot avoid with the piece kept' },
  breakPrep: { file: 'services/breakTiming.ts', says: 'the move gets a pawn break ready that the engine\'s line plays as the mover\'s next move or the one after: it clears the square the pawn lands on, guards it where it was lost before, or puts a rook on the file the break opens' },
  breakStopped: { file: 'services/breakTiming.ts', says: 'the move takes away a pawn break of the other side\'s that was worth something and landed safely: after it the break cannot be played, or the pawn is lost on its square by the legal exchange' },
  pressureOf: { file: 'services/targetSelector.ts', says: 'the move brings a piece against a pawn of theirs no pawn can guard (isolated or backward) that the mover\'s pieces can outnumber, with the count of attackers and guards, and the siege the engine\'s line builds on its file: the rooks doubled, three heavy pieces stacked, or Alekhine\'s gun' },
  kingSiege: { file: 'services/kingSiege.ts', says: 'a king its attackers now outnumber, either side\'s: the pieces aimed at it (batteries counted) against its defenders, and the defenders two moves or more from helping, counted on the board' },
  backRankWeakness: { file: 'services/kingSiege.ts', says: 'a king on its back rank with no luft, where one piece is all that answers a rook or queen check there — taken off, the same check is mate' },
  loadedDiscovery: { file: 'services/kingSiege.ts', says: 'a piece that is all that stands between its own rook, bishop or queen and the other king: it moves with check, and the piece it can take on the way' },
  deepCombination: { file: 'services/deepCombination.ts', says: 'a move that gives up material away from the other king and is taken, and the forced follow-up in the engine\'s line that wins it back with interest or mates (WO-DANYA-READS-01 group 8)' },
  kingSacrifice: { file: 'services/kingSiege.ts', says: 'a move that gives up material by the other king and is taken: what it opens (the king dragged out, a shelter pawn gone, a defender pulled away) and the forced follow-up in the engine\'s line that ends in mate, the material back or a scored attack' },
  minorMatchup: { file: 'services/minorMatchup.ts', says: 'one knight against one bishop, settled, and which is better: the knight against a bad bishop or on a closed board with an outpost, the bishop on an open board with pawns on both wings; and the bishop the wrong colour for its rook\'s pawn, a draw' },
  desperadoAt: { file: 'services/desperado.ts', says: 'two of the mover\'s pieces hanging, and the engine\'s best move sells the one that is lost anyway: it captures on its way out' },
  pawnCutsGuard: { file: 'services/pawnLines.ts', says: 'the square a pawn lands on cuts an enemy slider off from a piece it guarded, which has no guard now' },
  chainBase: { file: 'services/chainBase.ts', says: 'a piece that comes to the base of a pawn chain — to guard your own, lost by the count before, or to hit theirs, lost by the count after' },
  pinnedPawnGuard: { file: 'services/pinnedPawnGuard.ts', says: 'a square whose pawn guard is pinned to its king and can\'t take back, hit by the move just played' },
  castlingTakenAway: { file: 'services/castlingTakenAway.ts', says: 'the move just played took castling away: a square the king must cross or land on is now covered, by the piece that moved or along the line it opened' },
  castlingWing: { file: 'services/castlingWing.ts', says: 'which way the king castled against their pawns: toward files they have no pawn on (roads for their rooks) or away from them' },
  blockade: { file: 'services/blockade.ts', says: 'a piece put directly in front of an enemy passed pawn (or a knight or bishop in front of an isolated centre pawn), safe there: the pawn cannot move, and why the piece holds — no pawn can ever kick it, a knight still covering its squares, no enemy bishop for that colour; or the blockader of a passed pawn walking away, the pawn free to push' },
  structureRules: { file: 'services/structureRules.ts', says: 'the isolated d-pawn\'s rules as the board shows them: the isolani coming once the c-pawn is taken, the tempo rule while the bishop that takes back is home, and the owner keeping the pieces on' },
  lostSquares: { file: 'services/lostSquares.ts', says: 'the square their last move stopped guarding that nothing of theirs guards now, kept when the engine\'s reply steps onto it' },
  breakNotReady: { file: 'services/breakReady.ts', says: 'their move prepares a centre pawn push, and the student\'s attackers on its square outnumber their guards: the push is not ready' },
  queenGrab: { file: 'services/queenGrab.ts', says: 'the student\'s queen takes a flank pawn: how many squares it has from there, the poisoned-pawn check' },
  lineCompare: { file: 'services/choiceTurn.ts', says: 'the move played against the engine\'s best on the same board, each line played until the captures stop: what the played line gives up that the best keeps' },
  playedEarly: { file: 'services/choiceTurn.ts', says: 'the move played is the best line\'s next move for its mover, played one move early: first the best move, then this' },
  tradeRun: { file: 'services/queenGrab.ts', says: 'their capture after two or more captures in three moves, the student to move: look at the board fresh' },
  queenChased: { file: 'services/queenChased.ts', says: 'in the first twelve moves a move that is not a capture hits the other side\'s queen, off its home square, with tempo while that side has fewer than three knights and bishops out: the queen\'s moves so far against the pieces out, and the move gained when the hitter is a piece developed or a pawn' },
  pieceMovedAgain: { file: 'services/pieceMovedAgain.ts', says: 'one piece moved again while the others wait at home: two moves where one would do, back on a square it stood on, its third trip with minors undeveloped' },
  tradeOfferAt: { file: 'services/tradeOffer.ts', says: 'a quiet queen, bishop or knight move that offers an even trade while the mover is ahead: every trade brings the won ending closer' },
  fileTradeAt: { file: 'services/fileTrade.ts', says: 'a rook trade for an open file: the challenge (trade, it is even; step off, the file is the mover\'s) or the trade that hands the file to the mover\'s other rook or queen' },
  pawnEndingTradeAt: { file: 'services/pawnEndingTrade.ts', says: 'a capture that trades the last pieces, along the engine\'s line, into a king-and-pawn ending the mover is pawns up and winning' },
  tradeKeptAt: { file: 'services/tradeKept.ts', says: 'an even trade on offer that the move kept off the board, with the board\'s reason: the piece guards a man, presses the king, the mover is behind, or the offered piece threatens nothing' },
  pawnBreak: { file: 'services/pawnBreak.ts', says: 'the pawn break and what it is for: the pawn it strikes (the base of their chain, a pawn of their king\'s cover), the file it opens for the rooks, the bishop it frees' },
  chainLever: { file: 'services/chainLever.ts', says: 'their pawn chain, its base and the student\'s pawns that reach it — said one move before the lever, proven by the engine\'s own top move' },
  openCentre: { file: 'services/openCentre.ts', says: 'their pawn offers to open the centre and the student is better developed — said before the capture, proven by the engine\'s own top move' },
  closedCentreKick: { file: 'services/closedCentreKick.ts', says: 'their pawn kicks a piece of yours, and with the centre locked a lost move costs little — proven by the engine moving that piece' },
  kingDefender: { file: 'services/kingDefender.ts', says: 'their king stepped in to guard a pawn, and a king is a poor defender — proven by the engine wanting a check' },
  queenHunt: { file: 'services/queenHunt.ts', says: 'a queen hit by a smaller piece with no safe square to run to, or one (and the move that traps it there); or a queen that leaves a square one move would have trapped it on' },
  secondAttacker: { file: 'services/secondAttacker.ts', says: 'a piece joins another against a target: the count of attackers and guards, and what taking there now wins (or the mate it threatens)' },
  outOfReach: { file: 'services/outOfReach.ts', says: 'a piece put where no pawn and no smaller piece can chase it, against the square where it could be chased' },
  poisonedPiece: { file: 'services/poisonedPiece.ts', says: 'a piece that looks loose but cannot be taken: every capture of it walks into a forced mate in one or two' },
  everyMate: { file: 'services/everyMate.ts', says: 'the mate played, and the other moves that mate on the same board' },
  pawnCentre: { file: 'services/pawnCentre.ts', says: 'a side\'s pawns on its own d/e fourth-rank squares (with a third-rank pawn that can safely join them) that the other side has no centre pawn to contest, and the squares in the enemy half they take away' },
  centreDuo: { file: 'services/centreDuo.ts', says: 'two of a side\'s pawns side by side on neighbouring central files on its fourth or fifth rank, against the other side\'s central pawns doubled or isolated' },
  harmlessWeakPawns: { file: 'services/harmlessWeakPawns.ts', says: 'a doubled pair a side\'s piece guards and no enemy piece can aim at in one quiet move, the side no worse than half a pawn: the weakness does not matter on this board' },
  noSafeChecks: { file: 'services/noSafeChecks.ts', says: 'the side to move has checks but every one gives the checking piece away, while the other side, given the move, has a safe check of its own' },
  kingRace: { file: 'services/kingRace.ts', says: 'in an ending with a passed pawn on its fifth rank or further, each king\'s walk to the square that escorts it home, counted step by step, and whose king gets there first' },
  kingBoxMove: { file: 'services/kingBox.ts', says: 'against a bare king, the rook or queen move that shrinks the box its file and rank shut the king into, with the box\'s size before and after' },
  promotionWithCheck: { file: 'services/promotionWithCheck.ts', says: 'a check that drives the defending king onto the rank the checker\'s passed pawn queens on, so the promotion later comes with check' },
  habitCues: { file: 'services/habitCues.ts', says: 'his habit lines in fixed words, each only on a board where its own check holds, the check in the same sentence: which squares a move leaves open, every unguarded pawn of theirs, a hole watched twice, holding the hedgehog pawns, resetting goals when the phase changes, no fixed mating idea, no fixed pawn push' },
  inaccessibleHole: { file: 'services/inaccessibleHole.ts', says: 'the hole a pawn move leaves next to its file that no enemy knight or bishop can reach in four moves, and the enemy pawn pushes the move stops' },
  wingWithoutPieces: { file: 'services/wingWithoutPieces.ts', says: 'a wing pawn lever pushed past the third rank with none of the pusher\'s pieces near that wing, so the file it opens is opened for the other side' },
  pinStrain: { file: 'services/pinPressure.ts', says: 'the pin the move just made (not on the board before it): the pinned piece guards units of its side off the pin line that the pinning side attacks, and it cannot keep guarding them without losing what stands behind; and the frozen pin on the board, a piece pinned to its own king with no legal move. Both seats' },
  situationLesson: { file: 'services/situationLesson.ts', says: 'the lesson the board after the move teaches by its state, both seats, naming its pieces: a clean pawn lead (keep it simple), a lead of a piece or more (convert by trades or attack; a pawn given back is fine), a mate threat (answer it first), a queen and bishop battery and its order, attacked loose pieces, a pin the pinned side can break for a tempo, a king walk or check while castling is still possible, the bishop pair with open centre files, a locked centre and its breaks, a knight that would block its unmoved c-pawn in a queen\'s pawn structure, an early queen move that forks or pins with minors still home; a queen against a pawn on its seventh (what a rook or bishop pawn alone would give, and whether stalemate is a worry)' },
  pinComing: { file: 'services/pinPressure.ts', says: 'the move was a pawn push that hits a piece; for every quiet, safe retreat of that piece, the same quiet move of the pusher\'s side makes a new pin whose pinned piece guards a unit that side attacks. Both seats' },
  deadWing: { file: 'services/wingWithoutPieces.ts', says: 'a wing (a-c or f-h files) with a king on it where every file has a pawn of each side, no pawns touch and nothing on its files is attacked, while the side to move attacks units elsewhere; read after a pawn move or capture, or when the wing was not dead before the move' },
  offMainRoad: { file: 'services/openingTheory.ts', says: 'a side chose a move under 5% of master games at a board with 40 or more, and now, with that side to move, the master games at the board fall under 50 for the first time (the book was 50 or more one ply before)' },
  tensionKept: { file: 'services/tensionRelease.ts', says: 'before the move: a tension capture the engine reads at least 0.3 worse than its quiet best, and what the recapture hands the other side (a piece developed, a file opened, a bishop freed, a pawn into the centre, a pawn left isolated)' },
  tensionReleased: { file: 'services/tensionRelease.ts', says: 'after the move: a tension capture played at least half a pawn worse than the quiet best, and what the recapture hands the other side' },
  urgentStrike: { file: 'services/urgentStrike.ts', says: 'the engine\'s best first move is active (a check, a capture, a pawn into their half, a hit on a piece) and leads the best quiet move by half a pawn or more, and after that quiet move their reply takes the strike off the board (its piece gone, its target gone, the move no longer legal)' },
  misplacedQueen: { file: 'services/misplacedQueen.ts', says: 'a queen that does little where it stands (pieceWork five or less) and, in an engine line within a third of a pawn of the best, goes quietly to a square where it does twice as much, naming what it hits there' },
  discoveredAttacks: { file: 'services/discoveredAttack.ts', says: 'a move of the side to move that steps a piece off the line between its own bishop, rook or queen and an enemy king or piece of a minor\'s worth or more, proven by playing every legal reply: after each, the discovering side\'s best capture (counted to the end of its trades on that square), plus what its move took, less what the reply took and less what the other side then wins elsewhere, still wins two pawns\' worth or mates — more than was already there to take; the line is the move, their best defence, the capture. Both seats (the other side\'s on the board handed to them)' },
  answeringMove: { file: 'services/answeringMove.ts', says: 'the threat the side to move faces (what the other side would gain at once if it were their move: two pawns\' worth or more, a mate apart) and every natural answer tried — move the attacked piece, take an attacker, add a guard, block the line: exactly one holds (after it the other side wins less than two pawns\' worth, net of what the answer took), and every other legal move, a check included, fails too' },
  ownThreat: { file: 'services/ownThreat.ts', says: 'what a move now threatens, with the move that carries it out: the move handed back to its mover after it is played, the mate or the win of two pawns\' worth or more (a promotion, the best capture to the end of its trades) that the board before the move did not give, while the other side cannot win as much at once; a capture they can take back and a check are not this read' },
  theirWorstPiece: { file: 'services/theirWorstPiece.ts', says: 'the other side\'s worst-placed piece (findWorstPlacedPiece: on the rim, behind its own pawns, or with a square or none), which the engine\'s best line neither moves nor trades for four moves' },
  kingInOpen: { file: 'services/kingInOpen.ts', says: 'a king off its castled squares or its two back ranks, with at most one file of pawn cover, that two or more enemy pieces can check, queens on and the attacker at least level by the engine; and the other half: a king with at most one pawn of cover but three or more of its own pieces next to it, surrounded by its own pieces' },
  kingActivityGap: { file: 'services/kingActivityGap.ts', says: 'in an ending (no queens, two pieces a side at most), one king two or more steps closer both to the centre and to the enemy pawns, its side at least level by the engine' },
  zugzwangIfPassed: { file: 'services/zugzwangIfPassed.ts', says: 'kings and pawns only (six men at most), searched by its own exact-rules count: with the other side to move every move it has drops material within N plies, while the side to move wins nothing in N + 1, so it has to lose a tempo' },
  leverPasser: { file: 'services/leverPasser.ts', says: 'a pawn move in the engine\'s best line (the side to move\'s first, or the other side\'s inside it) that touches an enemy pawn and, after the trades, gives its side a new passed pawn on its file or the next, still passed at the line\'s end' },
  coordinationGap: { file: 'services/coordinationGap.ts', says: 'one side\'s pieces all guarded with at most one idle (pieceWork under four), the other side\'s with two or more loose or idle, the coordinated side most of a pawn better by the engine' },
  endgameVerdict: { file: 'services/endgameVerdict.ts', says: 'from the engine\'s top lines: checks that bring the same position back while the side is a pawn up and its best line does something else; a level board whose best line has no pawn move and no capture for six moves; or a worse side (one to three and a half pawns) whose best move is quiet and against whom nothing is taken for six moves; or a known drawn ending the line confirms level, a point or more down (drawnEnding: no pawns to mate with, the wrong bishop, a rook pawn or a lone pawn with the king in front, opposite-coloured bishops, a rook each with every pawn on one wing)' },
  defenderInTime: { file: 'services/defenderInTime.ts', says: 'in an ending without queens, a knight\'s shortest route to a square hitting a loose enemy pawn, against the defending king\'s walk to a square beside it, when the king needs no more moves and the engine\'s line does not win the pawn' },
  tactify: { file: 'services/tactify.ts', says: 'within a pawn and a half of level with a quiet best move: an equally good quiet move (within 40 centipawns) that hits a loose piece or pawn, a bigger piece, or brings a pawn at their king, more than the best move does' },
  seventhRankMate: { file: 'services/seventhRankMate.ts', says: 'two rooks or queens on the other side\'s second rank, that king on its back rank, no check of theirs that mates, and what keeps it so: a rook or queen of the defender\'s on its back rank, the king touching one of the attackers; with the engine\'s lines, no mate within three moves' },
  planIdeas: { file: 'services/planIdeas.ts', says: 'the plan read off the structure, both seats: the pawn moves that hit a pawn chain (front link first, with the pawn move that prepares a lever square the other side guards more), a pawn-guard for an advanced central pawn their pieces hit at least as often as it is guarded (on the move, among the engine\'s good moves), a pawn deep in your half no pawn can ever guard and the quiet moves that hit it, a pawn capture that leaves such a pawn, the attack on a king behind a g-pawn fianchetto (close the centre, Be3/Qd2, castle long, Bh6, the h-pawn at g6), an opposite-wing storm none of the engine\'s good moves starts while a piece move is as good, a wing majority when pawns up or queens off (the support push and the candidate), the rooks to the open central file and behind an attacked central pawn once minors are out and the king castled, the engine\'s line developing a minor from home next, a queen, rook or knight of the best line swinging to the enemy king\'s wing, and from the move that reached the board: a rook move giving up short castling only, a piece freeing its own pawn for a break, a pawn move leaving a pawn no pawn can guard' },
  lineTactics: { file: 'services/lineTactics.ts', says: 'the tactic a line lands and its targets, both seats, off the engine\'s lines: a fork that collects one target (a unit guarded only by a king in check counts as loose), a pin a moved or uncovered slider makes to the king or a bigger piece, a discovered attack on the king or a loose or bigger piece, a pinned piece hit by a cheaper unit, the bishop sacrifice on h7/h2 with a knight check behind it, the mate the line ends in with the blocks on the way, a loose piece taken later in a line that nets it — said for the move played, the board\'s best line (or the move that walked into it), the mover\'s best move missed, and the side to move\'s tries ("if …"); and with no line: a standing pin a cheaper unit hits, and the pawn defence of a hit unit whose take-back opens a line onto a loose piece' },
  secondFront: { file: 'services/secondFront.ts', says: 'the side the engine\'s best line favours by half a pawn has three in four of its pieces on the other king\'s wing, the line captures nothing there, the line moves a piece across or a pawn on the far wing, and a pawn of its on the far wing (a–c or f–h) is one or two clear pushes from hitting an enemy pawn there' },
  lateralRookDefence: { file: 'services/lateralRookDefence.ts', says: 'a rook of the side to move in the other half, moving only along its rank in the side\'s first four moves of the best line, to a square from which it newly guards a pawn or piece of its own that an enemy piece attacks' },
  squareForPiece: { file: 'services/squareForPiece.ts', says: 'in a line within half a pawn of the best, a quiet pawn push among the side\'s first three moves leaves a square on the c–f files, its fourth rank or beyond, that no pawn of its can ever guard, and cuts an enemy bishop or knight from three or more safe squares to one or none' },
  tradeRelievesCramp: { file: 'services/tradeRelievesCramp.ts', says: 'in a middlegame (a queen on, four pieces a side) the side short of room — by the one space rule, or with an enemy knight or bishop planted on its third or fourth rank and its pieces at 85% of the other\'s safe squares or fewer — makes an even trade (of that planted piece) in its first three moves of a line within half a pawn of the best' },
  queenKnightNet: { file: 'services/queenKnightNet.ts', says: 'the side the line favours by a pawn and a half (or the side to move on an unscored line) has a queen and a knight; after one of its first four moves the other king has one square or none, the queen and the knight each cover one of its squares, and without either it would have two or more' },
  selfBlock: { file: 'services/selfBlock.ts', says: 'in a king race of the side to move (kingRace), the best first move is a knight, bishop or rook move that keeps its king\'s walk to the escort square shortest, while two or more other squares of that piece stand on the walk and lengthen it' },
  mateThreatLever: { file: 'services/mateThreatLever.ts', says: 'a quiet move among the side to move\'s first three in the best line threatens mate in one (the null move), the line never mates, and it ends a pawn or more up on material; a pawn better by the line where scored' },
  lineEndReads: { file: 'services/lineEnds.ts', says: 'what the engine\'s line ENDS in when it ends in neither material nor mate: the two board readers asked at the line\'s end board instead of the board on screen — a mating net round a king (matingNet), or a king under siege the line itself produces (kingSiege + siegeSpeaks, silent when the same siege already holds on the board in front of the student). Stamped and graded on the end board; the board half is the line, never squares from another position' },
  deflectionOn: { file: 'services/deflection.ts', says: 'a deflection on the board, no engine: a capture or a check (not a mate) of the side to move that a piece of the other side can take back on its square; after that recapture a capture on a square the recapturing piece guarded before wins material there, where before the move the exchange on that square won nothing; and every legal answer to the move leaves the side two pawns up or more against the board before it (what it took, less what the answer took, plus its best capture after, a mate counting as everything). Both seats: the side to move\'s, and the other side\'s handed the move' },
  checkCensus: { file: 'services/attackReads.ts', says: 'the mating-square census: every check one side has (on the board with that side to move, or handed the move), two at least and none mating, and after each the king\'s every legal reply is a step to one and the same square — no block, no capture — so that one square is all that stands between the checks and mate; with the engine\'s lines, a mate of the side to move within three moves is the mate\'s lesson instead' },
  attackLeader: { file: 'services/attackReads.ts', says: 'which piece leads the attack: in the engine\'s best line for the side to move, ahead by a pawn and a half or more with its queen on (unscored, a line that mates), its first move brings a piece (not a promotion, not a capture of a piece) to bear on the enemy king or a square next to it, and within its next two moves a different kind of piece follows it in while the leader still stands and no piece is won on the way; the two then outnumber the king\'s defenders; and the order has the board\'s why — the leader comes with check, covers the square the follower lands on, or clears its path' },
  defenderArrival: { file: 'services/attackReads.ts', says: 'does the defender arrive in time: the engine\'s best line for the side to move mates in two to four moves (played out on the board), and every piece of the other side not already guarding a square next to its king needs that many moves or more to get there (counted on the board, `kingSiege.away`): the nearest one is named with its count against the mate\'s' },
  matingNet: { file: 'services/matingNet.ts', says: 'a king every square of whose is its own piece\'s or covered by the other side (read with the king lifted), and the other side has a mate in one there, its own or handed the move; each flight square named once under the piece covering most' },
  pictureLedger: { file: 'services/pictureLedger.ts', says: "each side's working assets (a passer whose next square is free, a minor on an outpost, a rook on a file free of its own pawns) and the weaknesses the other side can get at (an enemy piece standing safely on a square hitting it within two moves, or a lever); a pawn held only by pieces — no pawn of its own guards it now or by one push — with an enemy lever on it now or after one push, naming the pieces tied to it and the lever move — only things a fact on the board is about, each resting on those facts" },
  pictureCounterplay: { file: 'services/pictureLedger.ts', says: "the other side's one resource, a pawn break (a push or pawn capture that hits a pawn) or a quiet piece move that makes a new threat (the must-defend read), alive when the engine's best line plays it and dead when a move of that line makes it unplayable or losing; a break the line leaves alone is never said" },
  pictureTarget: { file: 'services/pictureLedger.ts', says: "the most vulnerable reachable weakness of the other side, picked by comparing every candidate: pieces and levers that can get at it within two moves against pieces and pawns that can guard it, and whether it can run; only one the attackers outnumber — and the plan's target, a pawn or piece the attackers win a race on in three or four moves (pieces routed by the one quiet-route search, the guards given the same moves), with the route of the piece that wins it" },
  frozenTarget: { file: 'services/frozenTarget.ts', says: 'a weak pawn (findWeakPawns) that cannot advance or capture, no pawn of its side on a neighbouring file level or behind to guard it, and more pieces of the other side that can stand safely hitting it within two moves than of its own that can stand safely guarding it' },
  queenlessMate: { file: 'services/queenlessMate.ts', says: 'no queen on the board, and a move that mates at once: the side to move\'s, or the other side\'s handed the move (the mate it threatens)' },
  pieceTempo: { file: 'services/pieceTempo.ts', says: 'a quiet move by an idle (pieceWork under four) knight, bishop or rook onto a square nothing wins, newly hitting a piece (not a pawn) whose capture gains material to the end of the trades and that cannot take it back; never one the engine lists more than a pawn worse than its best' },
  keySquaresOn: { file: 'services/keySquareRead.ts', says: 'kings and pawns only: a passed pawn\'s key squares (two ranks ahead on its file and the two beside it, also one rank ahead from its 5th; a rook pawn\'s two squares beside the corner) and whose king stands on one, gets one after every king step of the other side (the opposition, no spare pawn move), or can step onto one now; K+P v K with the pawn safe: it queens whoever is to move' },
  kpDrawReason: { file: 'services/kpSolver.ts', says: 'kings and pawns only (seven men at most), solved exactly by retrograde analysis one pawn configuration at a time (a queen the other king cannot take at once and that does not stalemate wins against pawns three pushes or more from queening; anything else unknown, never guessed): the board is a proven draw while one side has more pawns (or is the side whose win was lost), and the solved moves say why — the defending king on the square in front of the passed pawn or on its key square, the attacker\'s most testing try and the answer that holds, or the only move that holds' },
  shoulderOn: { file: 'services/shoulderRead.ts', says: 'kings, pawns and rooks: a king that wants the squares in front of the other side\'s passed pawn, or beside its own, kept away by the other king beside it or by a rook whose file or rank lies between — the king\'s fewest steps there as the board stands against the count with that piece lifted off, two moves more or no way at all' },
  wonEnding: { file: 'services/wonEnding.ts', says: 'kings and pawns only (seven men at most), a win proven by the exact solver (kpVerdict), and the shape on the board that wins it, the first that holds: a passed pawn with a clear path and the other king outside its square (the double step and the side to move counted) while none of theirs queens as fast; two connected passed pawns the king cannot take (each guarded by the other or by the king, or taking it leaves the king outside the square of the other); the winner\'s king on a key square of its passed pawn, or the opposition with a key square after every king step; a passed pawn guarded by a pawn against a side with pawns; a passed pawn three files or more from every other pawn against a side with pawns. No shape, nothing said' },
  connectedPassersOn: { file: 'services/connectedPassers.ts', says: 'two connected passed pawns (next-door files, ranks at most one apart) on the 6th or both past the 5th with the other king more than two squares from each, against one rook, bishop or knight: an exact chess.js search, the pawns\' side playing pawn and king moves only (any move in check), proves a pawn queens and stands within four moves against every defence' },
  pictureVerdict: { file: 'services/pictureVerdict.ts', says: 'the verdict read AFTER the tries (WO-PICTURE-01 P3): the band of the engine\'s best is the check; the source is the winning-looking tries of the side to move (the plan\'s try at its target, a capture, a check, a threat, a lever, a passer push, the king in an ending, a move that newly hits a piece) that the refuters ruled out or whose line sends the piece straight back — better and every such try fails is "better, but hard to finish"; the best move a direct try whose line wins material is "it works now"; level with them failing is "no direct way in"; none read is the band said plainly' },
  picturePlan: { file: 'services/pictureVerdict.ts', says: 'the plan as the try that survives (WO-PICTURE-01 P3): where a direct try failed and none works, the engine\'s best move, named as the rook lift when its line lifts a rook up its file and across, with the computed link to each failed try — down the best line, a move of the side to move whose piece newly guards the unit the refuting reply took, newly hits the piece that made the reply, or adds an attacker on the target the reply held, while that piece still stands; and what the purpose computer reads the move for' },
} satisfies Record<string, CatalogRow>;

export type ComputerName = keyof typeof COMPUTER_CATALOG;

/** ONE FACT, every door's and every composer's input. */
/** Why a try is a real candidate (`lineTactics.CandidateWhy`): set on every
 *  fact about a try; the decider caps tries by it. */
export type CandidateWhy = 'tempting' | 'close' | 'natural' | 'played-before' | 'equal';
export interface CoachFact {
  /** WHICH FACT IT IS — REQUIRED, unique among the facts handed to one
   *  decision (WO-STORY-MATRIX-01 P1-5). A door knows a fact by this and never
   *  by its words: the voice package may trim a sentence, two facts may share
   *  words ("It also guards e5" / "guards e5"), and Review rewords a fact on
   *  its way in. What a door kept carries it back (`VoiceFact.factId`). */
  id: string;
  /** What kind of fact it is (the one vocabulary). */
  kind: CoachFactKind;
  /** Its group — always `FACT_GROUP[kind]` (`placeFact`), never set by hand. */
  group: FactGroup;
  /** The computer that made it (a `COMPUTER_CATALOG` key). */
  computer: ComputerName;
  /** The step it is said in — DERIVED: `GROUP_STEP[group](seat)`. */
  step: ThoughtStep;
  /** The words, a whole sentence with its own subject — said when the fact
   *  leads its step ("You play h3 — it keeps their bishop off g4"). */
  text: string;
  /** The idea it states, as claim keys — the say-once ledger keeps one fact
   *  per claim across the whole lesson, review or game. At the deciding door
   *  they are also what a description claims beyond the relation its squares
   *  draw (`supportedFacts`). */
  claims: readonly string[];
  /** The squares it is about (the board's half; support is read off these). */
  squares: readonly string[];
  /** What rides on it — the step's lead is the fact worth most. REQUIRED: a
   *  gap, or the named reason it has none (`NO_STAKES`). */
  stakes: Stakes;
  /** Its proof, or why it needs none (REQUIRED, proof.ts). */
  proof: FactProof;
  /** Whose move or plan it is about. At the deciding door, a fact about what
   *  the opponent is doing TO the student breaks a tie inside a same-claim
   *  group (`selectFacts`). */
  seat: FactSeat;
  /** IT NAMES A MOVE THE STUDENT HAS YET TO FIND — REQUIRED (P1-5; OS-10,
   *  LEARN NAMES NO MOVE UNASKED): a move of theirs that is legal on the board
   *  they move on next (`namesPlayableStudentMove`). The Learn door holds such
   *  a fact until the move is past. A lesson or a review shows the student a
   *  line they asked to see, so nothing there is theirs to find. */
  namesStudentMove: boolean;
  /** THE PLAN THREAD IT IS ON (REQUIRED, WO-STORY-MATRIX-01 P1-8b) — the
   *  seat's plan it advances, keyed by its goal (`gameStory.threadKey`: a
   *  passer made is a step on that side's passer thread, an outpost planted a
   *  step on the outpost's), or `{ none: 'local' }`: a fact about the move
   *  alone. Read by the game's story when the door keeps the fact
   *  (`StoryStore.commitFacts`), so a thread is followed by what was SAID on
   *  it, on every surface. */
  thread: ThreadKey | typeof LOCAL_THREAD;
  /** The board the claim was computed on; the package grades it there. */
  fen: string;
  /** A try's fact: why the try is a real candidate. Absent: not a try. */
  candidateWhy?: CandidateWhy;
  /** A try's fact from `tryLines`: the try's price, an effect of the try
   *  itself, or a description of a board along its line (`tryLineRole`) —
   *  the composer says a try's price and why ahead of its line's boards. */
  tryRole?: TryRole;
  /** A second board it may describe (the one before the move). */
  altFen?: string;
  /** The lines it says, played on the board. */
  lines?: readonly SpokenLine[];
  /** The skill it teaches (a MisconceptionTagId), when its computer knows it —
   *  the fade reads it per skill, before the fact's layer or lane. */
  skill?: string;
  /** THE STUDENT'S HOLE THE SURFACE ALREADY MATCHED to this exact fact — the
   *  student term of its value (`factValue`'s `matched`). Absent: the door
   *  joins the fact's kind to the record. Null: the student has no record of
   *  it — grey, never a hole borrowed from a coarser bucket. */
  hole?: WeaknessSignal | null;
  /** The motif it names, in the one tactic vocabulary (tacticVocabulary.ts) —
   *  the weakness join, where its computer names one. */
  motif?: TacticType;
  /** Teach or describe, where its computer knows (a structural judgement can
   *  be either; the book move always teaches) — else `FACT_ROLE` over its
   *  kind. The door values a reason over a description. */
  role?: FacetRole;
  /** THE FACT WITHOUT THE MOVE (LEARN NAMES NO MOVE UNASKED, David
   *  2026-10-10): for a fact that names the student's move, the same idea
   *  said without it — its own words, proof, squares and line, so a surface
   *  that holds the move back still says what stays true. */
  heldForm?: HeldForm;
  /** ITS WORDS BEHIND A LINE THAT NAMED THE MOVE ("It also …"): a surface
   *  that already said the move says this instead of naming it again. */
  alsoText?: string;
  /** THE STANDING SAID ONCE (composerSaysOnce, gotham-jelena: "You're clearly
   *  better" led the verdict on four moves running): when `claim` was already
   *  said in this voice, the fact is said as `text`, without it. */
  onceSaid?: { claim: string; text: string };
  /** The moves it draws, each only when the fact is said: their move it
   *  warns about, the move it asks the student to play (engine-vouched), a
   *  route walked hop by hop on its own boards. */
  marks?: FactMarks;
  /** Which beat of the opening's story it is (`openingStoryAt` only) — Learn
   *  speaks each beat in its own lane (`STORY_LANE`). */
  storyBeat?: StoryBeat;  /** THE PICTURE'S CONCLUSION IT STATES (`pictureVerdict`, `pictureLedger`
   *  computers only): the game's story keeps it as a thread
   *  (`StoryStore.commitFacts`), so an unchanged conclusion is said once and
   *  a changed one is said as a change (`planThread.tellPictureFacts`). */
  conclusion?: PictureConclusionId;
}

/** A fact said without the move it names — see `CoachFact.heldForm`. */
export type HeldForm = Pick<CoachFact, 'text' | 'proof' | 'squares' | 'lines' | 'motif'> & {
  /** A POINTER AT THE STUDENT'S NEXT DECISION (David 2026-11-05: "keep the
   *  point at moves without stating them for beginners but not … for players
   *  that don't need it"): the skill it is a hint for. Learn's door says it
   *  only while that skill is red or grey in the student's record, once a game,
   *  and the move it points at counts as prompted. Absent: the same fact about
   *  the move already played, minus the move's name — said for everyone. */
  points?: MisconceptionTagId;
};

/** One move drawn on the board. */
interface MarkMove { from: string; to: string }

/** The moves a fact draws — see `CoachFact.marks`. */
export interface FactMarks {
  theirs?: MarkMove;
  play?: MarkMove;
  route?: ReadonlyArray<MarkMove & { fen: string }>;
}

/** A fact about the move alone — on no plan thread (`CoachFact.thread`). The
 *  one constant every producer answers with. */
export const LOCAL_THREAD = { none: 'local' } as const;

