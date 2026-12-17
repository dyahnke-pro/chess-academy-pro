// THE ONE COMPOSER (WO-ONE-COACH-01, David 2026-10-30: "All of this is built!
// Why is it not wired in?" → the wiring map: 336 teaching computers reached
// the voice through 25 composers that each picked, ranked and deduped their
// own way, and decided on WORDS — so the same move got a different reason on
// every surface and the lesson composer heard 18 of the 121 computers that say
// what a move changed).
//
// One thought per move, in Danya's order (THE HEART: what the move changed →
// the moves you'd weigh and why each falls short → "not yet, first this" → the
// line played out → the habit). Every computer hands it a FACT — the step it
// says, the claim it makes, the squares, what is at stake, its proof, the seat
// — never a sentence to be read back. The composer:
//   1. places each fact in its step (the producer says which; never read off
//      the words);
//   2. orders each step by how deep the fact sits (`factDepth`: a hidden
//      consequence and the move's own job first, the obvious last), then by
//      the priors fitted on the writers and on Danya (`thought-policy.json`);
//      a red skill on the student's record rises;
//   3. HANDS THE VOICE ONLY THE IDEAS HE WOULD SAY (`handedToVoice`, David
//      2026-12-04) — one claim once, a skill the record proves (green) held, a
//      fact the board refutes never said, and a fact below the fitted bar held
//      as `not-his-idea`. 🔴 REPLACES "says every verified find" (2026-11-12),
//      DELETED rather than annotated (the Lake Butler rule);
//   4. says each claim once (the say-once memory a lesson, a review or a game
//      keeps), through the one voice package (board truth, no praise, no
//      interface talk).
// Surfaces differ only in which steps they ask for and whose record they
// read; the order and the choice are this file's.
import { mirrorKeyOn, mirrorKeyedText } from './mirrorKey';
import { Chess } from 'chess.js';
import { rawFiring } from './firingSwitch';
import { composerSelect } from './danyaSelect';
import { shortenLevel } from './recordShortening';
import { fadeText, type FadeLevels } from './fadeText';
import { stripThink } from '../utils/thinkPause';
import type { SaidSet } from './gameStory';
import { emitEverything, everythingListening } from './everythingEvents';
import { isStaked, stakeValue } from './factStakes';
import { placeFact, type CoachFact } from './coachFact';
import thoughtPolicy from '../data/thought-policy.json';
import danyaPrior from '../data/danya-idea-prior.json';
import type { MisconceptionTagId } from '../data/misconceptionTags';
import type { HeatState } from './holdRate';
import { sameIdea, isByProduct, type IdeaKind } from './ideaKind';
import { sameClaim } from './factSelector';
import { buildVoicePackage, claimKey, joinSpoken, spokenSentenceKeys, type VoiceFact } from './voicePackage';
import { TEACHING_MOVES } from './teachingMoves';
import { buildPicture, isDetailOf } from './positionPicture';
import { causeDirection } from './factRelations';
import { rotateStem } from '../utils/rotateStem';
import { inHisVoice as hisVoiceOf } from './hisVoice';

/** THE STEPS OF ONE THOUGHT, in the order they are said (WO-THINK-01):
 *    danger  — what is attacked on the board right now (always first);
 *    name    — the opening, once;
 *    yours   — what the student's move changed;
 *    theirs  — what the opponent's move changed;
 *    choices — the moves you'd weigh and why each falls short;
 *    notYet  — "not yet, first this";
 *    line    — the line played out, to what it achieves;
 *    board   — the idea on the board: the plan, the structure, the trip;
 *    verdict — what the position is about now;
 *    habit   — the habit that finds it next time. */
export type ThoughtStep = 'danger' | 'name' | 'yours' | 'theirs' | 'choices' | 'notYet' | 'line' | 'board' | 'verdict' | 'habit';
export const THOUGHT_ORDER: Record<ThoughtStep, number> = {
  danger: 0, name: 1, yours: 2, theirs: 3, choices: 4, notYet: 5, line: 6, board: 7, verdict: 8, habit: 9,
};

/** Every computer that hands the composer facts. A new one fails to compile
 *  until its depth is said (`SOURCE_DEPTH`). */
export type ThoughtSource =
  /** The opening's story (`openingStory`): the thread across the moves — the
   *  road chosen, its price, their setup, the key break, the plan. */
  | 'openingStory'
  | 'moveWhy' | 'briefing' | 'boardTeacher' | 'moveJob' | 'fundamental' | 'deepFact' | 'binding'
  | 'pieceRoute' | 'refuted' | 'alternatives' | 'prophylaxis' | 'notYet' | 'bestLine' | 'counterThreat' | 'theirAim' | 'planChoice' | 'moveOrder' | 'structureLines' | 'purpose' | 'studentMove'
  /** The king walked by hand (`kingWalk.ts`): the squares, the route, the bishop kept home, the rule. */
  | 'kingWalk'
  /** The reply tree (`ifTheyPlay.ts`): if they X, you play Y — the likely replies and their answers. */
  | 'ifTheyPlay'
  /** The bait (`ifTheyPlay.baitBranch`): the trap the student's move set — the reply many players at this level choose that loses. */
  | 'baitSet'
  /** The moves a player weighs (`weighedMoves.ts`): the tempting move refuted, the move of the same worth, the square. */
  | 'weighed'
  /** The teaching moves' new computers (2026-11-05): the pawn break (`pawnBreak.ts`). */
  | 'teachingMove'
  /** The position's standing when the move changed it (`reviewMoveBriefing.evalReading`). */
  | 'evalRead'
  /** Opening theory, calculated (`openingTheory.ts`): main move, other tries, reply, score. */
  | 'openingTheory'
  /** What a move stops, the order it keeps, the line it cuts (`moveStops`, `pieceOutFirst`, `lineCut`). */
  | 'moveGains'
  /** The club index's known mistakes and traps (`knownSlips`, the registry rows). */
  | 'knownSlip'
  /** What a costly move allows (`costReason` → `allowedClause`): the line that punishes it. */
  | 'costReason'
  /** What the move threatens two or three moves deep (`moveThreat`): the null-move line that wins material the board did not offer before. */
  | 'moveThreat'
  /** A gambit's idea and the engine's verdict (`gambitIdea`): what is given, what comes back, whether it pays. */
  | 'gambitIdea'
  /** A standing read of the board through the one registry (`boardComputers`):
   *  a piece trapped, a pin to walk out of, a queen grab, the structure — read
   *  on a board with no move to explain (Learn how to think's step boards). */
  | 'boardRead'
  /** Two pieces hanging: the one lost anyway takes something first (`desperado.ts`). */
  | 'desperado'
  /** A check that goes nowhere: blocked or side-stepped, and it cost (`emptyCheck.ts`). */
  | 'emptyCheck'
  /** The picture's conclusions (WO-PICTURE-01): the verdict after the tries,
   *  the plan that survives them, the ledger, their counterplay, the target. */
  | 'picture'
  /** 🔴 THE SPEED-RUN DEPTH (`thinkAloud.depthClauses`) — Naroditsky's own
   *  habits of thought read off the board: their habit and yours, keep the
   *  tension, provoke, the trigger, the flaw to stop, the hole a move opened,
   *  the test of what a move prevents. Built since WO-ONE-COACH-01 and read by
   *  `positionFacts` (Learn's door, chat, the tapped read) — but Review's walk
   *  never touches `positionFacts`, so on the surface whose whole job is the
   *  deep dive the entire family was silent (measured 2026-12-03 against his
   *  four Sicilian speedruns: 59% of his ideas were in NO fact on a Review
   *  turn, and `computer-reach` put 104 computers out of Review's reach). It
   *  comes in through the move's own fact pool, so it ranks and says-once with
   *  everything else rather than becoming a second voice. */
  | 'speedRun'
  /** 🔴 THE STANDING BOARD READS (`BOARD_DEPTH` in `moveThoughtFacts`) — a pin
   *  or fork in waiting, a trade that walks into a pin, a pin with a pile-on, a
   *  piece one guard is holding, the plan this board offers. Reachable only
   *  through `positionFacts` until 2026-12-03, so Review and the lessons said
   *  none of them. */
  | 'boardDepth';

/** ONE FACT, the composer's only input — the one fact shape (`coachFact.ts`),
 *  its step derived from its kind, with what this composer ranks by: the
 *  computer's source, the idea it states and its weight. Only the lesson
 *  composer's producers answer those today; they join the one fact when
 *  every producer emits it (WO-STORY-MATRIX-01 P1-6). */
export interface ThoughtFact extends CoachFact {
  source: ThoughtSource;
  /** The words when it speaks BEHIND its step's lead ("It also makes luft"),
   *  where the lead already named the move. Absent: `text` serves both. */
  alsoText?: string;
  /** Which idea it states (ONE vocabulary). Two facts of one idea on the same
   *  squares are one idea: the step keeps the one that leads. */
  idea: IdeaKind;
  /** The producer's own importance on this board, 0–100 (the briefing's
   *  aspect weight, the fundamental's weight) — the order after the stakes. */
  weight: number;
  /** It only restates what the board shows (the capture, the check, a bare
   *  develop) — THE QUIET-MOVE RULE: a step of nothing else is not said. */
  restates?: boolean;
}

/** WHAT A SURFACE ASKS FOR. Every surface says the same steps in the same
 *  order, and of the finds it is handed keeps each one (what reaches it is the
 *  bar's call, `handedToVoice`); a question picks its steps itself. */
export interface ThoughtRegister {
  /** The steps this surface says (in THOUGHT_ORDER whatever order is given). */
  steps: ReadonlySet<ThoughtStep>;
}

/** The surfaces that compose through here. Learn had a row and no caller
 *  (deleted, WO-STORY-MATRIX-01 P1-1, 2026-10-30): a surface that comes to the
 *  composer answers its register here first. Chat composes an answer (the
 *  question picks the steps, `questionThought`, David 2026-11-06). */
export type ThoughtSurface = 'lesson' | 'review' | 'chat';
const ALL_STEPS: ReadonlySet<ThoughtStep> = new Set(Object.keys(THOUGHT_ORDER) as ThoughtStep[]);
export const THOUGHT_REGISTER: Record<ThoughtSurface, ThoughtRegister> = {
  lesson: { steps: ALL_STEPS },
  review: { steps: ALL_STEPS },
  chat: { steps: ALL_STEPS },
};

/** The say-once memory a lesson, a review or a game keeps across its moves:
 *  sentence and claim keys already spoken — the story's ledger (`SaidSet`,
 *  a lesson line's or Review's), or a plain set a caller keeps on trial. */
export interface ThoughtMemory {
  keys: SaidSet;
  /** WHAT THE SURFACE'S OTHER LINES ALREADY SAY ON THIS MOVE (one idea said
   *  once): Review's facets teach a principle, a threat, a trade or the move's
   *  job through their own lines; the composer holds the same idea here as
   *  already said, and the hold is recorded (never a surface filter). */
  alsoSaid?: AlsoSaid;
}

/** The ideas, sources and source-ideas another line on this move already says. */
export interface AlsoSaid {
  ideas: ReadonlySet<string>;
  sources: ReadonlySet<string>;
  sourceIdeas: ReadonlyArray<{ source: string; ideas: ReadonlySet<string> }>;
}

/** Does another line on this move already say this fact's idea? */
/** A fact's OWN claims: those that are not a family prefix of another of its
 *  claims ("situation:pin-breakable" beside "situation:pin-breakable:g5f6d8").
 *  Say-once matches these only (README rule 3: not the same CLAIM said in the
 *  last few moves): a family key is a category, and a second pin, a second
 *  open file, is a new claim (b3, the 256: five situationLesson and habit
 *  facts held already-said on another instance of their family). */
export function ownClaims(f: Pick<ThoughtFact, 'claims'>): string[] {
  return f.claims.filter((c) => !f.claims.some((o) => o !== c && o.startsWith(`${c}:`)));
}

export function saidElsewhere(f: Pick<ThoughtFact, 'idea' | 'source'>, a: AlsoSaid | undefined): boolean {
  if (!a) return false;
  return a.ideas.has(f.idea) || a.sources.has(f.source) || a.sourceIdeas.some((x) => x.source === f.source && x.ideas.has(f.idea));
}

export interface ComposedThought {
  /** The thought, ready to speak. '' when nothing earned a word. */
  spoken: string;
  /** The facts that spoke, in spoken order. */
  kept: ThoughtFact[];
  /** Facts that did not speak, and why — so a quiet move is diagnosable. */
  held: Array<{ fact: ThoughtFact; why: 'step-not-asked' | 'same-idea' | 'by-product' | 'restates' | 'already-said' | 'refused' | 'record-green' | 'not-his-idea' | 'try-cap' | 'idea-owned-by-line' }>;
}

/** THE STEPS ANOTHER LINE ON THIS MOVE ALREADY LEADS (Review's rule or point
 *  on the same move, `speaksBehindLead`): there the composer's first fact is
 *  the move's second job, and nothing follows it. A surface whose composer
 *  speaks alone answers `NOT_LED`. */
export const NOT_LED: ReadonlySet<ThoughtStep> = new Set<ThoughtStep>();

/** THE MOVE'S SECOND JOB, said as its own kind (`two-jobs`, the teaching move
 *  M-TWO-JOBS) with the words it speaks. */
function asSecondJob(f: ThoughtFact, text: string): ThoughtFact {
  return { ...f, ...placeFact('two-jobs', f.seat), text };
}

/** WHAT THE MOVE GAVE UP IS NOT ONE OF ITS JOBS: a fact whose kind makes the
 *  opportunity-cost move (M-OPP-COST, `teachingMoves`) — "it also loosens your
 *  own king's cover", "concedes an isolated pawn" — is said behind the move as
 *  before, but never counted as a job nor said as one. */
function isCost(f: ThoughtFact): boolean {
  return TEACHING_MOVES[f.kind].includes('M-OPP-COST');
}

/** HOW DEEP A FACT SITS (David 2026-11-12: "I want second and third order
 *  consequences weighted heavily. Tactics, the deep line calculations. Traps."
 *  → "The obvious facts I want at the bottom of the list" → "Prophylaxis needs
 *  to be weighted highly"):
 *    hidden  — a consequence the board does not show: the line played out, what
 *              the move makes possible later, a stopped pin, kick or fork, a
 *              tactic, a trap, the move order, why the other move fails;
 *    why     — what the move does, with its reason;
 *    obvious — what anyone sees: it develops, castles, takes back, checks.
 *  A hidden fact is ALWAYS said and never folded into a plainer fact on the
 *  same squares, and an obvious one comes last. Measured on the benches (held
 *  out): putting the hidden facts FIRST lost both leads (Danya's 34.6 → 27.6,
 *  the writers' 48.7 → 40.6) — both lead with the move's own job and give the
 *  consequence next — so hidden and why share the top of the order. */
export type FactDepth = 'hidden' | 'why' | 'obvious';
/** The computers whose facts are consequences, never the move's face. */
export const SOURCE_DEPTH: Record<ThoughtSource, 'hidden' | 'why'> = {
  moveWhy: 'why', briefing: 'why', fundamental: 'why', boardTeacher: 'why', moveJob: 'why', pieceRoute: 'why',
  purpose: 'why', studentMove: 'why', kingWalk: 'why', planChoice: 'why', structureLines: 'why', teachingMove: 'why', evalRead: 'why', openingTheory: 'why', openingStory: 'why',
  // A stop is the move's reason, never above the answer to a threat (Fried
  // Liver 8…Nb4: "it stops Qd3" led over "their Nc3 is aimed at your knight
  // on d5, and this covers it").
  moveGains: 'why',
  // A known mistake and its punishment is a consequence the board hides.
  knownSlip: 'hidden',
  costReason: 'hidden',
  // A threat is the move's reason: what it asks the opponent to answer.
  moveThreat: 'why',
  gambitIdea: 'why',
  boardRead: 'why',
  desperado: 'hidden',
  emptyCheck: 'why',
  // The picture's conclusions: what the board comes to, said as a reason; a
  // fact on the same squares that says it plainer is the same idea.
  picture: 'why',
  // The speed-run depth is what the board HIDES — the habit the opponent keeps
  // repeating, the tension worth keeping, the flaw to stop before it stands.
  // None of it is the move's face.
  speedRun: 'hidden',
  // A danger the board is holding that the move neither made nor answered is
  // the definition of what the board hides.
  boardDepth: 'hidden',
  deepFact: 'hidden', binding: 'hidden', bestLine: 'hidden', notYet: 'hidden', prophylaxis: 'hidden', baitSet: 'hidden',
  // What their move aims at now is the attack itself, one claim with the
  // other lines on its square (decision baseline 2026-11-12: "Their Qd8 is
  // aimed at your queen on c8. Their queen attacks your queen on c8").
  theirAim: 'why',
  ifTheyPlay: 'hidden', counterThreat: 'hidden', moveOrder: 'hidden', refuted: 'hidden',
  alternatives: 'hidden', weighed: 'hidden',
};
/** The ideas that are consequences, or plain sight, whichever computer says them. */
export const IDEA_DEPTH: Record<IdeaKind, FactDepth> = {
  tactic: 'hidden', 'set-up': 'hidden', mate: 'hidden', order: 'hidden',
  // Why the other move falls short: the line that refutes it.
  choice: 'hidden',
  // A STOPPED pin, kick or fork (the move's job, the prophylaxis computer). A
  // square merely taken from a piece ("takes d5 from their bishop", the
  // fundamentals' reading) is the move's face, not a stop: Danya says those
  // 2.5% of the time (the 2026-11-12 graphs).
  prevent: 'hidden',
  develop: 'obvious', castle: 'obvious', recapture: 'obvious', check: 'obvious',
  // Square control and space: what a piece or pawn covers is on the board for
  // anyone to see (the board teacher's "covers f4, holding back their f-pawn",
  // the description the writers and Danya leave out).
  center: 'obvious', space: 'obvious',
  'win-material': 'why', trade: 'why', rescue: 'why', guard: 'why', threat: 'why', pressure: 'why', prepare: 'why',
  unpin: 'why', 'king-safety': 'why', 'attack-king': 'why', outpost: 'why', file: 'why',
  diagonal: 'why', 'passed-pawn': 'why', promote: 'why', weakness: 'why', tempo: 'why', 'king-activity': 'why',
  route: 'why', plan: 'why', eval: 'why', theory: 'why', structure: 'why',
};
/** AN IDEA THAT CONTAINS ANOTHER: a kick is an attack that gains time, a
 *  material win or a tactic is an attack that lands. On the same squares the
 *  containing fact is the claim said with more. */
export const SAYS_MORE: Partial<Record<IdeaKind, readonly IdeaKind[]>> = {
  tempo: ['threat', 'pressure'],
  'win-material': ['threat', 'pressure'],
  tactic: ['threat', 'pressure'],
  'attack-king': ['threat', 'pressure'],
  mate: ['threat', 'check', 'pressure'],
  // An attack on a target that can be won contains the bare attack.
  pressure: ['threat'],
};

/** The plain faces of a move that turn into its reason when they name what
 *  they act on (a develop that attacks e5, a check that forks). Square control
 *  and space always name squares, so naming them is no reason. */
const NAMED_IS_WHY: ReadonlySet<IdeaKind> = new Set<IdeaKind>(['develop', 'castle', 'recapture', 'check']);
export function factDepth(f: Pick<ThoughtFact, 'restates' | 'source' | 'idea' | 'squares'>): FactDepth {
  if (f.restates === true) return 'obvious';
  if (SOURCE_DEPTH[f.source] === 'hidden') return 'hidden';
  // A move's stop read off the board (the fundamentals, `moveStops`) is its
  // reason, never a hidden consequence above the answer to a threat.
  if (f.idea === 'prevent' && (f.source === 'fundamental' || f.source === 'moveGains')) return 'why';
  // THE MOVE'S JOB is its reason by construction (`bookMoveWhy`), and it marks
  // its bare forms itself (`isBareJob` → restates): "Kxf7 gets you a knight
  // for the pawn, but your king has left its back rank" is no plain recapture.
  if (f.source === 'moveJob' && IDEA_DEPTH[f.idea] === 'obvious') return 'why';
  // AN OBVIOUS IDEA THAT NAMES WHAT IT ACTS ON SAYS WHY: "Nf3 develops into
  // the game, attacking the pawn on e5, and it needs an answer" is the move's
  // reason; "it brings your knight out" is what anyone sees.
  if (NAMED_IS_WHY.has(f.idea) && f.squares.length > 0) return 'why';
  return IDEA_DEPTH[f.idea];
}

/** THE STUDENT'S RECORD, for the surfaces that know whose game it is (Review).
 *  Read off the one heat map (`holdRate`), never a second estimator. A lesson
 *  is the same for everyone and a question was asked, so both pass null. */
export interface ThoughtRecord {
  stateOf(skill: MisconceptionTagId): HeatState;
  /** The one shortener's levels (`recordShortening.recordLevels`): skills and
   *  layers together, read the same as every other door. */
  levels: FadeLevels | null;
}
/** THE SKILL A FACT TEACHES, by its idea and whose move it is — the record's
 *  row it is read against. Exhaustive: a new idea fails to compile until it
 *  says which skill it teaches, or that it teaches none. */
export const IDEA_SKILL: Record<IdeaKind, { student: MisconceptionTagId | null; opponent: MisconceptionTagId | null }> = {
  mate: { student: 'missed-your-mate', opponent: 'missed-their-mate' },
  'win-material': { student: 'missed-your-free-piece', opponent: 'hung-material' },
  tactic: { student: 'missed-tactic', opponent: 'missed-opponents-threat' },
  'set-up': { student: 'missed-set-up', opponent: 'missed-opponents-threat' },
  threat: { student: null, opponent: 'missed-opponents-threat' },
  pressure: { student: null, opponent: 'missed-opponents-threat' },
  check: { student: null, opponent: 'missed-opponents-threat' },
  prevent: { student: 'missed-opponents-threat', opponent: null },
  develop: { student: 'neglected-development', opponent: null },
  castle: { student: 'king-stuck-center', opponent: null },
  'king-safety': { student: 'weakened-king-safety', opponent: null },
  tempo: { student: null, opponent: 'tempo-handed' },
  space: { student: null, opponent: 'space-conceded' },
  trade: { student: 'bad-trade', opponent: null },
  'passed-pawn': { student: 'passed-pawn-neglected', opponent: null },
  promote: { student: 'passed-pawn-neglected', opponent: null },
  'king-activity': { student: 'passive-king-endgame', opponent: null },
  outpost: { student: 'misplaced-piece', opponent: null },
  route: { student: 'misplaced-piece', opponent: null },
  file: { student: 'passive-rook', opponent: null },
  plan: { student: 'no-plan', opponent: null },
  recapture: { student: null, opponent: null }, rescue: { student: null, opponent: null }, guard: { student: null, opponent: null },
  unpin: { student: null, opponent: null }, 'attack-king': { student: null, opponent: null }, center: { student: null, opponent: null },
  diagonal: { student: null, opponent: null }, weakness: { student: null, opponent: null }, choice: { student: null, opponent: null },
  order: { student: null, opponent: null }, eval: { student: null, opponent: null }, theory: { student: null, opponent: null }, structure: { student: null, opponent: null }, prepare: { student: null, opponent: null },
};
/** THE THREE TIERS (WO-TIERS-01, David 2026-11-17: "separate the computers.
 *  Facts vs teaching concepts … separate the key concepts from advanced
 *  concepts so beginners get fundamental teachings weighted higher"). Every
 *  fact carries its idea, so the tier is read off the idea, exhaustive: a new
 *  idea fails to compile until it says its tier.
 *  - fact: what the board shows (a hit, a threat, a check, material, a mate);
 *  - key: the fundamentals (develop, castle, the centre, trades, files, tempo);
 *  - advanced: plans, structures, prophylaxis, routes, outposts, move order. */
export type TeachTier = 'fact' | 'key' | 'advanced';
export const IDEA_TIER: Record<IdeaKind, TeachTier> = {
  mate: 'fact', 'win-material': 'fact', recapture: 'fact', rescue: 'fact', guard: 'fact', threat: 'fact',
  pressure: 'fact', tactic: 'fact', check: 'fact', eval: 'fact',
  trade: 'key', develop: 'key', castle: 'key', 'king-safety': 'key', center: 'key', tempo: 'key', file: 'key',
  diagonal: 'key', 'passed-pawn': 'key', promote: 'key', 'king-activity': 'key', unpin: 'key', 'attack-king': 'key',
  choice: 'key', theory: 'key',
  prevent: 'advanced', prepare: 'advanced', space: 'advanced', outpost: 'advanced', weakness: 'advanced',
  route: 'advanced', 'set-up': 'advanced', plan: 'advanced', structure: 'advanced', order: 'advanced',
};

/** The fundamentals the record can prove: the student's skill behind every
 *  key-tier idea (`IDEA_SKILL`). */
const KEY_SKILLS: readonly MisconceptionTagId[] = [...new Set((Object.keys(IDEA_TIER) as IdeaKind[])
  .filter((k) => IDEA_TIER[k] === 'key')
  .map((k) => IDEA_SKILL[k].student)
  .filter((t): t is MisconceptionTagId => t !== null))];

/** How much of the student's fundamentals the record holds green, 0–1 (grey
 *  and absent are not held: absent ≠ mastered). */
export function fundamentalsHeld(record: ThoughtRecord): number {
  if (KEY_SKILLS.length === 0) return 0;
  return KEY_SKILLS.filter((t) => record.stateOf(t) === 'green').length / KEY_SKILLS.length;
}

/** THE TIER'S WEIGHT, ALGO'D TO THE STUDENT (David 2026-11-17: "this is algo'd
 *  to the user … Not a hard and fast rule. It's just a weighting"). Read off
 *  this student's record, never the rating: while the fundamentals are not yet
 *  held, facts and key concepts rise; as they hold, advanced concepts rise in
 *  their place. A weighting inside the step's order — nothing is silenced by
 *  its tier. No record (a lesson, a question): no tilt. */
function tierLift(f: ThoughtFact, record: ThoughtRecord | null): number {
  if (!record) return 0;
  const held = fundamentalsHeld(record);
  return IDEA_TIER[f.idea] === 'advanced' ? POLICY.recordRaise * held : POLICY.recordRaise * (1 - held) / 2;
}

function recordStateOf(f: ThoughtFact, record: ThoughtRecord | null): HeatState | null {
  if (!record) return null;
  const skill = IDEA_SKILL[f.idea][f.seat];
  return skill ? record.stateOf(skill) : null;
}

/** THE ORDER INSIDE A STEP, FITTED (WO-COMPOSER-ORDER, 2026-11-12): the depth's
 *  band, then one prior per idea and per computer, fitted on the hand-written
 *  Watch beats and Danya's notes together (`scripts/bench/fit-composer-order.py`,
 *  half the courses and half his videos; scored on the other halves). A hidden
 *  idea or computer is never fitted below zero — David's rule, measured: it
 *  costs the writers' lead 1.4 points. */
const POLICY: {
  depth: Record<FactDepth, number>;
  ideaPrior: Partial<Record<IdeaKind, number>>;
  sourcePrior: Partial<Record<ThoughtSource, number>>;
  recordRaise: number;
} = thoughtPolicy as unknown as typeof POLICY;

/** What a fact is worth in its step's order. A red skill on the student's
 *  record rises within its band. */
function valueOf(f: ThoughtFact, record: ThoughtRecord | null): number {
  const red = recordStateOf(f, record) === 'red' ? POLICY.recordRaise : 0;
  return POLICY.depth[factDepth(f)] + (POLICY.ideaPrior[f.idea] ?? 0) + (POLICY.sourcePrior[f.source] ?? 0) + red + tierLift(f, record) + f.weight / 100;
}

/** The computers whose facts are tries — a move NOT played, refuted. */
const TRY_SOURCES: ReadonlySet<ThoughtSource> = new Set<ThoughtSource>(['refuted', 'alternatives', 'weighed']);

/** 🔴🔴 ONLY THE IDEAS HE WOULD SAY ARE HANDED TO THE VOICE (David 2026-12-04:
 *  "all board facts are getting through and marked as important. We need to
 *  mark Danya's ideas as important and leave the rest out from being sent to
 *  the composer. We don't delete the computers, we just don't send the facts
 *  to be spoken").
 *
 *  🔴 THIS REPLACES "EVERY VERIFIED FIND IS SAID … No floor, no bar, no count
 *  of jobs" (David 2026-11-12), DELETED rather than annotated (the Lake Butler
 *  rule). Every computer still runs and still feeds the student's record —
 *  nothing is deleted; only the HANDOVER is gated, and a barred fact is HELD
 *  with its reason (`not-his-idea`), so a quiet move stays diagnosable.
 *
 *  THE SCORE IS FITTED, NEVER TYPED (`gate.model` in
 *  `src/data/danya-idea-prior.json`, `scripts/bench/fit-danya-bar.py`):
 *  P(he says it | the fact's own cell) — the rate at which facts of that
 *  (idea, source), idea, computer and depth cover one of his tagged ideas on
 *  the SAME board, smoothed toward the corpus rate and averaged over the four
 *  cells. Fitted on half his videos, scored on the half never fitted on:
 *  held-out AUC 0.677.
 *
 *  🔴 NOT the family prior beside it (`ideaPrior`), which is for the ORDER:
 *  measured on 382 of his notes it separates at AUC 0.479 — worse than a coin
 *  flip — because a family's share is how much TIME he spends on it, never
 *  whether THIS fact on THIS board is one he says. Our biggest family, `plan`,
 *  scores -0.91 there and lands on one of his ideas 26.5% of the time;
 *  `choice` scores +0.92 and lands 7.0%.
 *
 *  A BAR, NEVER A CAP (G4.5): it admits everything worth the bar however many
 *  clear it, and three things clear it whatever they score —
 *    - the move's own TOP-STAKED fact, because the biggest thing on the board
 *      is always said (his lead idea is the highest-stakes idea of his note
 *      81% of the time). The move's TOP fact, not every staked one: `stakes`
 *      is a per-MOVE number — on 69% of his notes every staked fact carries
 *      the identical value, so `sv >= 100` alone waved through 44.2% of all
 *      facts, which cover his ideas 20.6% of the time against the corpus's
 *      22.0%, i.e. LESS often than average;
 *    - the opening's NAME, his instruction (2026-12-03: "Plz keep naming the
 *      opening");
 *    - the DANGER step, what is attacked on the board right now.
 *  The habit step is NOT exempt: ours was holding 31 plans and one habit, and
 *  a plan wearing a habit's step is exactly what the bar is for.
 *
 *  🔒 IT SHIPS AT 0 — the gate is live and bars nothing (David's rule: Review
 *  is the deep dive). Held out, every cut measured so far costs about a point
 *  of his teaching per 0.15 facts removed (`gate.sweep`), and the fitted half
 *  reads three times rosier than the held-out one, so the number is not picked
 *  until the score is refitted on his full corpus: 18,347 tagged ideas across
 *  320 videos against the 168 notes fitted here. Then it is one number. */
const GATE = (danyaPrior as unknown as {
  gate: { bar: number; stakeClearsCp: number; model: { base: number; rates: Record<string, number> } };
}).gate;
const BAR_EXEMPT_STEPS: ReadonlySet<ThoughtStep> = new Set<ThoughtStep>(['name', 'danger']);

/** How often he says a fact of this one's cell — its fitted cover rate. */
export function hisValue(f: ThoughtFact): number {
  const { base, rates } = GATE.model;
  const cells = [`is|${f.idea}|${f.source}`, `i|${f.idea}`, `c|${f.computer}`, `d|${factDepth(f)}`];
  return cells.reduce((sum, k) => sum + (rates[k] ?? base), 0) / cells.length;
}

/** Does this fact reach the voice at all? `topStake` is the biggest stake on
 *  this move (its own fact is always said); `bar` overrides the fitted bar —
 *  for the sweep that fits it, never for a surface. */
export function hisIdea(f: ThoughtFact, topStake = 0, bar: number = GATE.bar): boolean {
  if (BAR_EXEMPT_STEPS.has(f.step)) return true;
  const sv = stakeValue(f.stakes) ?? 0;
  if (sv >= GATE.stakeClearsCp && sv >= topStake) return true;
  return hisValue(f) >= bar;
}

/** THE HANDOVER. What the decider sends the voice, and what it keeps back with
 *  its reason. `bar` is the shipped bar unless the fitter's sweep passes its
 *  own. It runs BEFORE every other hold, because the passes further down
 *  RE-ADMIT facts held as `same-idea` and `by-product` when the fact they were
 *  held for never spoke — and a barred fact must not come back through that
 *  door. */
/** A FORCED MATE PROVEN BY ITS LINE (David 2026-12-09: "an idea built from a
 *  board must be said on that board" — a forced mate inside a try is the
 *  biggest thing on the board): the fact's proof carries a line that, played
 *  from its own board, ends in checkmate. Read off the moves, never the words.
 *  Such a fact is never held as not-his-idea. */
export function mateProven(f: ThoughtFact): boolean {
  const p = f.proof as { line?: { fen: string; sans: readonly string[] } } | null;
  const line = p && typeof p === 'object' && 'line' in p ? p.line : undefined;
  if (!line || line.sans.length === 0) return false;
  try {
    const c = new Chess(line.fen);
    for (const s of line.sans) c.move(s);
    return c.isCheckmate();
  } catch { return false; }
}

/** The family of an eval fact's claim: `standing:` and `standing-colour:`
 *  are one claim (the colour is the band said finer); `move:` claims say
 *  which move, not what is found. */
function evalFamily(claim: string): string | null {
  if (claim.startsWith('move:')) return null;
  const head = claim.split(':')[0];
  return head === 'standing-colour' ? 'standing' : head;
}

/** Same computer, different claims: two findings, not one idea said twice.
 *  Across computers the square rule stands ("keeps their bishop off g4" and
 *  "takes the g4 square away" are one idea). */
function claimsMatchWithin(a: ThoughtFact, b: ThoughtFact): boolean {
  // THE BOARD'S GRADE, ITS STANDING AND ITS REASON ARE THREE FINDINGS (danya
  // b3, the held dump: "material is level, yet your king on g1 is the problem"
  // and "under no immediate duress" were held behind a bare "They are clearly
  // better", the one claim they share being the kind `eval`). An eval fact
  // names few squares or none, so the square rule cannot tell them apart:
  // across computers its claim family does — the move's grade, the standing
  // (band or finer colour, one claim), a judgement, what the line comes to.
  if (a.idea === 'eval' && b.idea === 'eval' && a.computer !== b.computer) {
    const fa = a.claims.map(evalFamily).filter((x): x is string => x !== null);
    const fb = b.claims.map(evalFamily).filter((x): x is string => x !== null);
    // Different families are different findings; one family (two
    // judgements, a band and its colour) goes on to the claim rule below.
    if (fa.length > 0 && fb.length > 0 && !fa.some((c) => fb.includes(c))) return false;
  }
  const own = (f: ThoughtFact): string[] => f.claims.filter((c) => !c.startsWith('move:'));
  const ca = own(a); const cb = own(b);
  if (ca.length === 0 || cb.length === 0) return true;
  // ONE CLAIM VOCABULARY, WHATEVER COMPUTER SAYS IT (gate r7, QVw89_6fh2Y#231):
  // a split that moves one job of a computer into its own computer keeps the
  // claim namespace ("judge:choice:…" beside "judge:attack-no-mate:…"), and
  // two claims of one namespace are two findings exactly as they were inside
  // one computer. Across namespaces the square rule stands.
  if (a.computer !== b.computer) {
    const ns = (c: string): string => c.split(':')[0];
    if (!ca.some((c) => cb.some((d) => ns(c) === ns(d)))) return true;
  }
  return ca.some((c) => cb.includes(c));
}

/** THE TRIES ARE CAPPED AT THE DECIDER (README "When a computer fires",
 *  rule 2: tries are the noisiest family; on his 350 gold boards he discusses
 *  tries on half, and there usually ONE). Every try fact carries why it is a
 *  candidate (`candidateWhy`); the tries are ranked by that reason — the
 *  tempting move that fails, the close alternative, the natural move at the
 *  level, a move played before, an equal option — then by what is at stake,
 *  and the top try is said, a second only when it is close in value (the same
 *  reason, or within half a pawn). A try is one move: every fact about it
 *  stays with it. The move played is not a try. Held as `try-cap`, still
 *  computed. */
const WHY_RANK: Record<NonNullable<ThoughtFact['candidateWhy']>, number> = { tempting: 0, close: 1, natural: 2, 'played-before': 3, equal: 4 };
const CLOSE_TRY_CP = 50;
function tryOf(f: ThoughtFact): string | null {
  for (const c of f.claims) { const m = /^try:([a-h][1-8][a-h][1-8][qrbn]?)(?::|$)/.exec(c); if (m) return m[1]; }
  return f.candidateWhy ? `fact:${f.id}` : null;
}
export function capTries(facts: readonly ThoughtFact[], moveSquares: ReadonlySet<string> | null): { facts: ThoughtFact[]; held: ComposedThought['held'] } {
  const played = (uci: string): boolean => !!moveSquares && moveSquares.has(uci.slice(0, 2)) && moveSquares.has(uci.slice(2, 4));
  const groups = new Map<string, ThoughtFact[]>();
  for (const f of facts) {
    const t = tryOf(f);
    if (!t || !f.candidateWhy || (!t.startsWith('fact:') && played(t))) continue;
    groups.set(t, [...(groups.get(t) ?? []), f]);
  }
  // The cap is a firing rule (how many tries, which ones): with the rules off
  // (`DANYA_RAW_FIRING`, the build's recall measure) every try is handed on and
  // the fit sets the rule. David 2026-12-15: "our cap is wrong" — measured: he
  // does not pick lines by closeness in eval (scripts/danya-fit/TRIES-FINDINGS.md).
  if (rawFiring()) return { facts: [...facts], held: [] };
  if (groups.size <= 1) return { facts: [...facts], held: [] };
  const rankOf = (g: ThoughtFact[]): number => Math.min(...g.map((f) => WHY_RANK[f.candidateWhy!]));
  const valOf = (g: ThoughtFact[]): number | null => { const v = g.map((f) => stakeValue(f.stakes)).filter((x): x is number => x != null); return v.length ? Math.max(...v) : null; };
  const order = [...groups.entries()].sort((a, b) => rankOf(a[1]) - rankOf(b[1]) || (valOf(b[1]) ?? -Infinity) - (valOf(a[1]) ?? -Infinity));
  const [top, second] = order;
  const keep = new Set<string>([top[0]]);
  if (second) {
    const tv = valOf(top[1]); const sv = valOf(second[1]);
    const close = tv != null && sv != null ? tv - sv <= CLOSE_TRY_CP : rankOf(second[1]) === rankOf(top[1]);
    if (close) keep.add(second[0]);
  }
  const out: ThoughtFact[] = []; const held: ComposedThought['held'] = [];
  for (const f of facts) {
    const t = tryOf(f);
    if (t && groups.has(t) && !keep.has(t)) held.push({ fact: f, why: 'try-cap' }); else out.push(f);
  }
  return { facts: out, held };
}

export function handedToVoice(
  facts: readonly ThoughtFact[],
  bar: number = GATE.bar,
  voice: boolean = false,
): { facts: ThoughtFact[]; held: ComposedThought['held'] } {
  const topStake = facts.reduce((m, f) => Math.max(m, stakeValue(f.stakes) ?? 0), 0);
  const held: ComposedThought['held'] = [];
  const kept = facts.filter((f) => {
    if (!f.text.trim() || mateProven(f) || (hisIdea(f, topStake, bar) && (!voice || hisVoiceOf(f)))) return true;
    held.push({ fact: f, why: 'not-his-idea' });
    return false;
  });
  return { facts: kept, held };
}


/** HIS VOICE (`hisVoice.ts`, one table for every door): a fact a computer of
 *  pure noise made is held as `not-his-idea` on every surface but chat. */
export { inHisVoice } from './hisVoice';

/** The ideas a lesson's one-reason rule never holds behind the move's lead:
 *  what wins, mates or must be answered now. */
const FORCING_IDEAS: ReadonlySet<IdeaKind> = new Set<IdeaKind>(['mate', 'win-material', 'threat', 'pressure', 'tactic', 'rescue', 'attack-king', 'promote', 'check']);

/** 🔴🔴 IMPORTANCE DECIDES WHAT IS SAID FIRST (David 2026-12-03: "I want the
 *  importance to dictate what gets said first").
 *
 *  🔴 THIS REPLACES "his step order first, the stakes inside a step", which is
 *  DELETED rather than annotated (the Lake Butler rule). That layer went on in
 *  WO-ONE-COACH-01 (2026-10-30) over G4.5.15's value-first ranking; David's
 *  ruling restores value-first, so the step is now the TIE-BREAK.
 *
 *  MEASURED, which is why he asked (286 notes, nine Sicilian speedruns): HIS
 *  own first idea is the highest-stakes of all the ideas in that note **81% of
 *  the time** (66/81 where he gives two or more and we can price them) against
 *  ~45% by chance — he ranks, and the thing he ranks by is what our own stakes
 *  computer prices. We opened on his lead idea 23% of the time and said it on
 *  average 3.3rd, so the important statement arrived two or three sentences
 *  late: "your knight isn't really hanging, now it's technique" at position 13
 *  behind the half-open g-file.
 *
 *  TWO STEPS STAY PINNED, because neither is an idea competing on importance:
 *  the opening's NAME is a once-a-game frame ("This game is the Sicilian"), and
 *  the HABIT is a closer, which G4.5.15 step 6 already fixes last ("the habit
 *  that finds it next time, appended LAST"). Everything between them ranks by
 *  its computed stakes.
 *
 *  THE MOVE'S JOB IS STILL REQUIRED and cannot be dropped — that is a separate
 *  re-admission pass below, not this sort, so it survives losing the lead. */
const PINNED: Record<ThoughtStep, number> = {
  name: -1, habit: 1,
  danger: 0, yours: 0, theirs: 0, choices: 0, notYet: 0, line: 0, board: 0, verdict: 0,
};

/** 🔴 WHAT THE MOVE CHANGED LEADS (WO-DANYA-SHAPE, David 2026-12-06: "is there
 *  a calculable fact that makes his ideas stronger? … deterministic"). A fact
 *  about a square the move came from or landed on is NEWS; a standing read of
 *  the board ("their pawn on a7 is isolated", the ledger, the generic plan) was
 *  true a move ago too. MEASURED on the hand-labelled gold set (5 of his games,
 *  123 notes, `data/danya-gold/`): a fact touching the move's squares is his
 *  idea 26% of the time against 12% for the rest, and ranking by how many of
 *  the move's squares a fact touches, then by its stakes, opens on his idea in
 *  29 of 87 notes against 24 for the stakes alone and 15 for the composer
 *  before it. */
function touchesMove(f: ThoughtFact, moveSquares: ReadonlySet<string> | null): number {
  if (!moveSquares) return 0;
  let n = 0;
  for (const sq of new Set(f.squares)) if (moveSquares.has(sq)) n += 1;
  return n;
}

function orderWith(record: ThoughtRecord | null, moveSquares: ReadonlySet<string> | null): (a: ThoughtFact, b: ThoughtFact, ia: number, ib: number) => number {
  return (a, b, ia, ib) => (PINNED[a.step] - PINNED[b.step])
    || (touchesMove(b, moveSquares) - touchesMove(a, moveSquares))
    // THE STAKES LEAD (David's ruling): the biggest thing on the board is the
    // first thing said, whichever step it belongs to. An unstaked fact ranks
    // below every staked one (G4.5.15 step 5) and then falls back on his step
    // order, so nothing among them becomes arbitrary.
    || ((stakeValue(b.stakes) ?? 0) - (stakeValue(a.stakes) ?? 0))
    || (THOUGHT_ORDER[a.step] - THOUGHT_ORDER[b.step])
    // THE STORY FOLLOWS THE MOVE (his order: what the move changed first): the
    // opening's thread — the price paid, their setup, the key break — is said
    // behind whatever the move itself does, never ahead of it.
    || (Number(a.source === 'openingStory') - Number(b.source === 'openingStory'))
    // THE MOVE'S JOB OUTRANKS A TRY at equal stakes (CLAUDE.md rule 3: the move
    // and its jobs are required, the tempting tries come after them).
    || (Number(TRY_SOURCES.has(a.source)) - Number(TRY_SOURCES.has(b.source)))
    // The learned kind weight only breaks a tie.
    || (valueOf(b, record) - valueOf(a, record))
    || (ia - ib);
}

/** The steps that say what a move did: a fact there on the squares a picked
 *  fact names is ONE CLAIM in other words ("guards e5" /
 *  "supports the center, guarding e5") — the geometry is said once (G4.5.1).
 *  A hidden consequence on those squares is a different claim. */
const MOVE_STEPS: ReadonlySet<ThoughtStep> = new Set<ThoughtStep>(['yours', 'theirs']);

/** WHEN ANOTHER LINE ALREADY LEADS THE MOVE'S STEP (Review's rule or point
 *  on the same move), a fact here speaks unless it restates the board or says
 *  that line's squares again — a hidden consequence always speaks. */
export function speaksBehindLead(f: ThoughtFact, leadSquares: ReadonlySet<string>): boolean {
  if (f.restates === true) return false;
  const depth = factDepth(f);
  // Behind a line that already teaches the move, what anyone sees adds nothing
  // ("…Nxd5 — the knight lands in the centre", then "it adds its weight to f4").
  if (depth === 'obvious') return false;
  return depth === 'hidden' || !sameClaim({ sq: f.squares, family: null }, { sq: [...leadSquares], family: null }, 'one-move');
}

/** ONE THOUGHT from the facts a move earned. */
export function composeThought(
  given: readonly ThoughtFact[],
  surface: ThoughtSurface,
  memory: ThoughtMemory | null,
  ledOutside: ReadonlySet<ThoughtStep>,
  /** The student's record where the surface knows whose game it is (Review);
   *  null on a lesson (the same for everyone) and an asked question. */
  record: ThoughtRecord | null,
  /** REQUIRED: the squares the move this thought is about came from and
   *  landed on — what it changed leads (`touchesMove`). Null where the thought
   *  is about a board, not a move (a How-to-think step). */
  moveSquares: ReadonlySet<string> | null,
): ComposedThought {
  // NO THINK PAUSE ON A COMPOSED THOUGHT: Learn's pause ("question ‖ answer",
  // the answer waiting for the student's move) belongs to Learn's live turn.
  // A lesson, Review, chat and a How-to-think step say the question and its
  // answer as one line — the mark is never spoken or shown (the priority read
  // reached a How-to-think step as "What's the priority here? ‖ Their pawn…").
  const given2 = given.map((f) => ({ ...f, text: stripThink(f.text), ...(f.alsoText !== undefined ? { alsoText: stripThink(f.alsoText) } : {}) }));
  const reg = THOUGHT_REGISTER[surface];
  // THE BAR RUNS FIRST (`handedToVoice` above): an idea he would not spend a
  // sentence on never reaches the voice. Held, never deleted — its computer
  // still ran and still fed the student's record.
  // HIS VOICE (`hisVoice.ts`): no surface but chat says a noise computer's
  // line. ONE REASON A MOVE is the lesson's alone: Review is the deep dive and
  // says every job (David 2026-12-04: "Review is suppose to be a deep dive").
  // WHAT HE WOULD SAY AT THIS MOVE (`danyaSelect`): on a lesson, the fitted
  // selector picks the move's facts in place of the kind bar — held out on his
  // own games it says his idea far more often than the order did. The old bar
  // stays one flag away (`COMPOSER_SELECT`).
  // Review has its own table and its own flag (`REVIEW_SELECT`), fitted on his
  // review talk only.
  // THE BAR IS LEARN'S ALONE (David 2026-12-09: "an idea built from a board
  // must be said on that board"; Review is the deep dive): Review holds no
  // fact as not-his-idea — neither the fitted selector nor the kind bar runs
  // there. Only a noise computer's line stays out (his voice, as on every
  // surface but chat).
  // 🔴 ONLY HIS IDEAS ARE SPOKEN (David 2026-12-09 22:48) — this REPLACES the
  // fitted bar, the noise-computer voice filter and their exemptions (the
  // move's top fact, the opening's name, the danger step) on the lesson and
  // Review: a fact is spoken only when its computer and claim shape are one of
  // his built ideas (`danyaIdeas.isHisIdea`, the one table). The rest is held
  // as not-his-idea — computed, recorded, never said. Chat answers anything
  // (David 22:50): it keeps its own handover.
  const handed = surface === 'chat'
    ? handedToVoice(given2, GATE.bar, false)
    : ((): { facts: ThoughtFact[]; held: ComposedThought['held'] } => {
      // THE MIRROR KEY decides on a mirrored video (`mirrorKey.ts`): his keyed sentences only.
      const his = mirrorKeyOn()
        ? given2.flatMap((f) => { const k = mirrorKeyedText(f.text); return k ? [k.text === f.text ? f : { ...f, text: k.text, alsoText: undefined }] : []; })
        : given2.filter((f) => hisVoiceOf(f));
      const notHis = given2.filter((f) => !his.some((h) => h.id === f.id)).map((f) => ({ fact: f, why: 'not-his-idea' as const }));
      // EVERY BUILT IDEA OF HIS IS HANDED TO THE VOICE: nothing fitted may
      // veto it (the fitted selector held built rows as not-his-idea — Fixer
      // D, 1671V8LrEwk#65, 26ZXZEiudhA#11).
      return { facts: his, held: notHis };
    })();
  // ONE REASON A MOVE was the old door's proxy for "what he would say": with
  // the selector picking, the move's facts it kept are his, and only the
  // same-claim, already-said and refused holds still apply.
  const voiceOnly = surface === 'lesson' && composerSelect() !== 'danya';
  // ON REVIEW A FACT THAT NAMES A SQUARE THE PICKED ONE DOES NOT IS A SECOND
  // FINDING (danya b3, the held dump: "their bishop on f8 can only come out to
  // e7" was held behind "…d6 shuts in their bishop on f8" — the same squares
  // plus the one that is the point). Only a fact that adds no square beyond
  // the picked one and the move is that claim said again.
  const addsSquare = (p: ThoughtFact, f: ThoughtFact): boolean => f.squares.some((sq) => !p.squares.includes(sq) && !(moveSquares?.has(sq) ?? false));
  const capped = surface === 'chat' ? { facts: handed.facts, held: [] as ComposedThought['held'] } : capTries(handed.facts, moveSquares);
  const facts = capped.facts;
  const held: ComposedThought['held'] = [...handed.held, ...capped.held];
  // ONE CLAIM, THE WORDS THAT SAY MORE: a fact whose idea another fact on the
  // same squares contains ("attacks your bishop on b5" inside "kicks your
  // bishop off b5, gaining time") is that fact said with less, whatever their
  // order — held before the order is read.
  // …AND OF ONE CLAIM IN THE SAME WORDS' WORTH, THE ONE WITH MORE AT STAKE
  // (David 2026-11-12: importance from the evaluation): "hits your pawn on d5,
  // and nothing guards it" over "attacks your pawn on d5".
  const oneClaim = (f: ThoughtFact, g: ThoughtFact): boolean => g.step === f.step && g.text.trim().length > 0
    && (factDepth(g) === 'hidden') === (factDepth(f) === 'hidden') && sameClaim({ sq: g.squares, family: null }, { sq: f.squares, family: null }, 'one-move');
  const staked = (f: ThoughtFact): number => stakeValue(f.stakes) ?? 0;
  /** The fact that says THIS fact's claim with more, when there is one. */
  // THE STANDING SAID FINER: "firmly in the driver's seat" is "clearly
  // better" with more (one `standingOf` read, one board), so the bare band
  // waits behind its colour.
  const colourOf = (f: ThoughtFact): ThoughtFact | null => (!f.claims.some((c) => c.startsWith('standing:')) ? null
    : facts.find((g) => g !== f && g.fen === f.fen && g.claims.some((c) => c.startsWith('standing-colour:'))) ?? null);
  const dominatorOf = (f: ThoughtFact): ThoughtFact | null => colourOf(f) ?? (!MOVE_STEPS.has(f.step) ? null
    : facts.find((g) => g !== f && oneClaim(f, g)
      && ((SAYS_MORE[g.idea] ?? []).includes(f.idea) || (g.idea === f.idea && staked(g) > staked(f)))) ?? null);
  // WHICH fact each one was held for — not just that it was. The hold is
  // decided here, BEFORE anything is picked, so it is a hold on a promise:
  // the fuller fact may yet be refused by the voice, already said, or proven
  // green, and then nothing says the claim at all. `undoHoldsOnPromises`
  // below settles that once the picking is done.
  const saidWithMoreBy = new Map<string, ThoughtFact>();
  // ON A MIRRORED VIDEO THE KEY IS THE DECIDER (mirrorKey.ts): every keyed sentence is one of his ideas
  // on this board, so no keyed fact is held behind another (a twin claim, a restated board, a line that
  // owns the idea, a say-once memory): only the same sentence twice is one.
  const KEYED = mirrorKeyOn();
  if (!KEYED) for (const f of facts) if (f.text.trim()) { const g = dominatorOf(f); if (g) saidWithMoreBy.set(f.id, g); }
  const saidWithMore = (f: ThoughtFact): boolean => saidWithMoreBy.has(f.id);
  for (const f of facts) if (f.text.trim() && saidWithMore(f)) held.push({ fact: f, why: 'same-idea' });
  const indexed = facts.map((f, i) => ({ f, i })).filter(({ f }) => f.text.trim().length > 0 && !saidWithMore(f));
  const order = orderWith(record, moveSquares);
  const sorted = indexed.sort((x, y) => order(x.f, y.f, x.i, y.i)).map(({ f }) => f);

  // ONLY THE IDEAS HE WOULD SAY (see the bar above, David 2026-12-04). A fact
  // is held when it is below the bar, the same claim as one already picked,
  // false on the board (the voice refuses it), already said in this lesson,
  // review or game, a skill the student's record proves (green), or the board
  // restated.
  const picked: ThoughtFact[] = [];
  const leadOf = new Map<ThoughtStep, ThoughtFact>();
  // A FACT THE VOICE WOULD REFUSE NEVER TAKES A PLACE (the reversed matrix,
  // 2026-11-06: "h4 or dxc5 — both hold here" led the choices step, was then
  // refused as untrue on the board, and the true "Nh5 is about as good" behind
  // it was held as not the lead's support — the step said nothing). The one
  // voice package is asked at pick time, against what is already picked.
  // Under the key a sentence is said once (its own words), never held for a claim another keyed sentence shares.
  const sentenceKeys = (ks: Iterable<string>): string[] => [...ks].filter((k) => !KEYED || !k.startsWith(claimKey('')));
  const pickedSaid = new Set<string>(sentenceKeys(memory?.keys ?? []));
  const keyedSaid = new Set<string>();
  const voiceRefuses = (f: ThoughtFact): ComposedThought['held'][number]['why'] | null => {
    const pkg = buildVoicePackage([{ kind: 'computed', text: f.text, fen: f.fen, altFen: f.altFen, squares: f.squares, claims: ownClaims(f), lines: f.lines, proof: f.proof }], undefined, pickedSaid);
    if (pkg.kept.length > 0) return null;
    return pkg.dropped[0]?.said ? 'already-said' : 'refused';
  };
  /** Say `said` (the fact as it will be heard) unless the voice refuses it;
   *  a refused fact is held and takes no place. */
  const pick = (f: ThoughtFact, said: ThoughtFact = f): boolean => {
    const refused = voiceRefuses(said);
    if (refused) { held.push({ fact: f, why: refused }); return false; }
    picked.push(said);
    const pkg = buildVoicePackage([{ kind: 'computed', text: said.text, fen: said.fen, altFen: said.altFen, squares: said.squares, claims: said.claims, lines: said.lines, proof: said.proof }], undefined, pickedSaid);
    if (!KEYED) for (const key of spokenSentenceKeys(pkg)) pickedSaid.add(key);
    return true;
  };
  for (const f0 of sorted) {
    // A standing already said: the fact is said without it (`onceSaid`).
    let f = !rawFiring() && memory && f0.onceSaid && memory.keys.has(claimKey(f0.onceSaid.claim))
      ? { ...f0, text: f0.onceSaid.text, alsoText: undefined, claims: f0.claims.filter((c) => c !== f0.onceSaid?.claim) }
      : f0;
    if (!reg.steps.has(f.step)) { held.push({ fact: f, why: 'step-not-asked' }); continue; }
    if (KEYED) {
      // …held only when every sentence of it is already picked in this thought (the same words twice);
      // two keyed sentences that open on the same move are two of his ideas, not twins.
      const t = mirrorKeyedText(f.text)?.text ?? f.text;
      const ss = t.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
      if (ss.every((x) => keyedSaid.has(x))) { held.push({ fact: f, why: 'same-idea' }); continue; }
      if (pick(f, { ...f, text: t, alsoText: undefined })) { ss.forEach((x) => keyedSaid.add(x)); if (!leadOf.has(f.step)) leadOf.set(f.step, f); }
      continue;
    }
    // ALREADY SAID in this lesson, review or game: it never takes a step's
    // lead, so the next fact of the step can say something new.
    if (memory && ownClaims(f).some((c) => memory.keys.has(claimKey(c)))) { held.push({ fact: f, why: 'already-said' }); continue; }
    // Held because another line on this move owns the fact's IDEA (not its
    // claim): named apart from already-said so the two causes count apart.
    if (memory && saidElsewhere(f, memory.alsoSaid)) { held.push({ fact: f, why: 'idea-owned-by-line' }); continue; }
    // ONE IDEA IS SAID ONCE, by the computer that leads it: "keeps their bishop
    // off g4" and "takes the g4 square away from their bishop" are one idea.
    // ON REVIEW, TWO FINDINGS OF ONE COMPUTER ARE ONE IDEA ONLY WHEN THEIR
    // CLAIMS MATCH (David 2026-12-09: computed and not said is open; Review is
    // the deep dive): two tries share squares and still say different things.
    // Learn keeps its one reason a move.
    if (picked.some((p) => p.step === f.step && sameIdea(p, f) && (surface !== 'review' || (claimsMatchWithin(p, f) && !addsSquare(p, f))))) { held.push({ fact: f, why: 'same-idea' }); continue; }
    // THE RECORD PROVES IT: a skill the student holds (green) is not taught
    // again — unless it is a danger now, or a consequence the board hides
    // (one rule with Learn's threat voice: green and hidden still speaks).
    // THE ONE SHORTENER (`recordShortening`): the fact's skill, else its
    // kind's layer. Silent is held; a danger or a hidden consequence still
    // says its short form; short says the point alone.
    if (process.env.DANYA_IDEA_DEBUG && !(f.idea in IDEA_SKILL)) console.log('IDEALESS', f.computer, f.source, String(f.idea), f.kind, f.text.slice(0, 80));
    const level = record ? shortenLevel(record.levels, IDEA_SKILL[f.idea][f.seat] ?? f.skill ?? null, f.kind) : null;
    const keepsPoint = f.step === 'danger' || factDepth(f) === 'hidden';
    if (level === 'silent' && !keepsPoint) { held.push({ fact: f, why: 'record-green' }); continue; }
    if (level) { const t = fadeText(f.text, 'short'); if (t !== f.text) f = { ...f, text: t, alsoText: undefined }; }
    const lead = leadOf.get(f.step);
    // A FACT THAT ONLY RESTATES THE BOARD ("it gives check", "it brings your
    // knight out") is not a find: behind a fact of its step it adds nothing.
    if ((lead || ledOutside.has(f.step)) && f.restates === true) { held.push({ fact: f, why: 'restates' }); continue; }
    if (MOVE_STEPS.has(f.step)) {
      const outside = ledOutside.has(f.step);
      if (!lead && !outside) { if (pick(f)) leadOf.set(f.step, f); continue; }
      const depth = factDepth(f);
      // ONE SAME-CLAIM RULE with the Learn door and Review (`factSelector.sameClaim`),
      // at the grain of one move's own job: a fact on the squares a picked fact
      // of this step names is that claim in other words.
      const oneOf = picked.some((p) => p.step === f.step && (factDepth(p) === 'hidden') === (depth === 'hidden')
        && sameClaim({ sq: p.squares, family: null }, { sq: f.squares, family: null }, 'one-move') && (surface !== 'review' || (claimsMatchWithin(p, f) && !addsSquare(p, f))));
      if (oneOf) { held.push({ fact: f, why: 'same-idea' }); continue; }
      const job = !isCost(f);
      const jobs = picked.filter((p) => p.step === f.step && !isCost(p));
      const jobsBefore = jobs.length + (outside ? 1 : 0);
      // A job after another job is one more of the move's jobs (its own kind);
      // a cost, or the move's first job, speaks as itself.
      const said = (text: string): ThoughtFact => (job && jobsBefore >= 1 ? asSecondJob(f, text) : { ...f, text });
      // Behind another producer's line on this move: the caller kept only
      // what speaks there (`speaksBehindLead`), in its own words.
      // Behind Review's own line on this move (a rule, a principle), the move's
      // own first job still speaks — the move's job is required — and the
      // rule below holds only the plain jobs after it.
      if (!lead) { if (pick(f, said(f.text))) leadOf.set(f.step, f); continue; }
      const firstJob = jobs.at(0) ?? lead;
      if (job && isByProduct(firstJob.idea, f.idea)) { held.push({ fact: f, why: 'by-product' }); continue; }
      // ONE REASON A MOVE, IN HIS VOICE: behind the move's lead only a
      // consequence the board hides is added ("which lands a discovered
      // attack"); a second plain job ("It also stakes out the center") waits.
      // A FORCING job is never a plain second job: "their queen attacks your
      // queen on c8, and it hangs" is the turn's danger, whatever led it (the
      // merge's composerSaysOnce read, 2026-12-04). Only a quiet job waits.
      if (voiceOnly && depth !== 'hidden' && !FORCING_IDEAS.has(f.idea)) { held.push({ fact: f, why: 'not-his-idea' }); continue; }
      pick(f, said(f.alsoText ?? f.text));
      continue;
    }
    // THE MOVE NAMED ONCE (human voice rule 3): a fact that has its words for
    // "behind a line that named the move" says them once a move step has
    // spoken, whatever its own step ("You play e5 — … It also freezes their
    // e6 pawn", never "e5 freezes" a third time, colle800 16.e5).
    const moveNamed = picked.some((p) => MOVE_STEPS.has(p.step));
    if (!lead) { if (pick(f, moveNamed && f.alsoText ? { ...f, text: f.alsoText } : f)) leadOf.set(f.step, f); continue; }
    pick(f, { ...f, text: f.alsoText ?? f.text });
  }

  // THE QUIET-MOVE RULE (WO-DECIDER-02): a step whose facts only restate the
  // board ("You play Nxe3 — it takes back the bishop") says nothing.
  for (const st of new Set(picked.map((f) => f.step))) {
    const inStep = picked.filter((f) => f.step === st);
    if (!KEYED && inStep.every((f) => f.restates)) {
      const at = picked.indexOf(inStep[0]);
      for (const f of inStep) { held.push({ fact: f, why: 'restates' }); picked.splice(picked.indexOf(f), 1); }
      // …AND THE FACT THAT EXPLAINS THE SAME IDEA TAKES ITS PLACE (task 172:
      // "it trades bishops" led the step, held "Bxe4 is a good trade — it takes
      // off their bishop that was bearing down on your king" as the same idea,
      // and was then dropped for only restating the board — the step said
      // nothing). A restating fact never silences the one that says why.
      const explains = held.find((h) => h.why === 'same-idea' && h.fact.step === st && h.fact.restates !== true && inStep.some((p) => sameIdea(p, h.fact)));
      if (explains) { held.splice(held.indexOf(explains), 1); picked.splice(at, 0, explains.fact); }
      // …AND A BY-PRODUCT OF THAT LEAD IS ONE NO MORE (2026-11-12, the
      // decision baseline: Bxc4 "completes the trade" led, held "it covers f7,
      // attacking their pawn there, which only their king guards" as its
      // by-product, and was then dropped — the move said nothing). With the
      // restating lead gone, what the move does from its square speaks.
      const freed = held.filter((h) => h.why === 'by-product' && h.fact.step === st);
      freed.forEach((h, k) => {
        held.splice(held.indexOf(h), 1);
        const first = !explains && k === 0;
        picked.splice(at + (explains ? 1 : 0) + k, 0, first ? h.fact : { ...h.fact, text: h.fact.alsoText ?? h.fact.text });
      });
    }
  }

  // 🔴 A HOLD ON A PROMISE IS UNDONE (Danya bench, game 1, 2026-12-03). The
  // pre-pass above holds a fact because ANOTHER fact says its claim with
  // more — decided over every fact, before a single one is picked. The pick
  // loop's own holds all weigh against `picked`, as its comment says ("held
  // only when it is the same claim as one ALREADY PICKED"); this one cannot,
  // so when the fuller fact is then refused by the voice, already said, or
  // proven green, the claim goes unsaid by BOTH of them.
  //
  // Measured on his own speedrun game: the move's own job
  // (`bookMoveWhy.moveJob`) was computed on 19 of the 25 notes, reached the
  // composer on 17 and spoke on 7 — and of the ten holds, nine read
  // `same-idea`. On notes 5 (c3, "they join their queen against your pawn on
  // d4"), 6 (Nf6, "it attacks their pawn on e4") and 28 (Rb8, "it attacks
  // their queen on b7") NO picked fact shares the job's step and idea at all:
  // each was held for a fact that never spoke. CLAUDE.md marks that fact
  // REQUIRED — "a turn whose move job was computed but left out cannot be
  // produced" — so this is the rule, not a preference.
  //
  // It re-admits into the fact's OWN step rather than at the end, because the
  // composer's order IS its pick order here, and a move's job said after the
  // habit is worse than one held. Same shape as the two passes just above.
  {
    const spoke = new Set(picked.map((p) => p.id));
    for (const f of KEYED ? [] : facts) {
      const g = saidWithMoreBy.get(f.id);
      if (!g || spoke.has(g.id) || spoke.has(f.id)) continue;
      if (!reg.steps.has(f.step)) continue;
      // Something else of its idea did speak in its step: the hold stands.
      if (picked.some((p) => p.step === f.step && sameIdea(p, f))) continue;
      // …NOR ANYWHERE ELSE IN THE TURN. A re-admission is a sentence added
      // AFTER the picking, so it must clear a stricter bar than a pick, not a
      // looser one: the pick loop weighs a fact against its own step because
      // the step is where its lead lives, but a late splice is heard beside
      // every sentence the turn already has. Scoped to its own step, this
      // pass put "It also attacks their pawn on c2." into a turn that had
      // said "From there it hits their pawns on c2 and h2" three sentences
      // earlier (decision baseline, sicilianClosed 1000 ply 56) — the same
      // claim, a different step, so the guard above never saw it. Both sides
      // must carry squares: `sameIdea` is true when either has none, which
      // across steps would collapse the turn to one sentence.
      if (f.squares.length > 0 && picked.some((p) => p.squares.length > 0 && sameIdea(p, f))) continue;
      const entry = held.find((h) => h.fact.id === f.id && h.why === 'same-idea');
      if (!entry) continue;
      held.splice(held.indexOf(entry), 1);
      // Behind a fact that already named the move, it speaks as one more of
      // the move's jobs (human voice rule 3: the move is named once).
      const lead = picked.find((p) => p.step === f.step) ?? null;
      // In his voice a plain second job never comes back behind a lead.
      if (voiceOnly && lead && MOVE_STEPS.has(f.step) && factDepth(f) !== 'hidden' && !FORCING_IDEAS.has(f.idea)) continue;
      if (!pick(f, lead ? asSecondJob(f, f.alsoText ?? f.text) : f)) continue;
      const got = picked.pop();
      if (!got) continue;
      let at = 0;
      for (let i = 0; i < picked.length; i++) if (THOUGHT_ORDER[picked[i].step] <= THOUGHT_ORDER[f.step]) at = i + 1;
      picked.splice(at, 0, got);
      spoke.add(f.id);
    }
  }

  // THE BECAUSE FOLLOWS ITS CONCLUSION (WO-PICTURE-01 P5, Danya's order: the
  // plan, then why — "Black is not in much of a hurry, and a rook lift can be
  // the solution"): the target and their counterplay the picture read are
  // said right after the plan or verdict they support, when the picture links
  // them (`isDetailOf`: the same piece on the same square of the same board).
  // Unlinked, each keeps its own step.
  becauseAfterConclusion(picked);

  // Say once, board-true: each picked fact through the one voice package, in
  // thought order, against everything already said (the memory, then this
  // thought's own earlier facts) — so a kept line is known by the fact it came
  // from, never matched back by its words.
  // HIS ORDER on a mirrored video: the key says when in the video he says each idea.
  // ON A MIRRORED VIDEO NOTHING COMES BACK: the passes above re-admit from every fact (the move's
  // job, a second job), so the key is applied once more here, by the fact's identity (a re-admitted
  // fact may be reworded as a second job), and everything else is held as not-his-idea.
  if (mirrorKeyOn()) {
    const order = new Map<string, number>();
    for (const f of facts) { const o = mirrorKeyedText(f.text)?.order ?? null; if (o !== null) order.set(f.id, o); }
    for (let i = picked.length - 1; i >= 0; i--) {
      if (order.has(picked[i].id)) continue;
      const [gone] = picked.splice(i, 1);
      const orig = facts.find((f) => f.id === gone.id) ?? gone;
      if (!held.some((h) => h.fact.id === orig.id)) held.push({ fact: orig, why: 'not-his-idea' });
    }
    picked.sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity));
  }
  const said = new Set<string>(sentenceKeys(memory?.keys ?? []));
  const kept: ThoughtFact[] = [];
  const keptVoice: VoiceFact[] = [];
  const named = new Map<string, number>();
  for (const f of picked) {
    // THE FULL NAME ONCE (voice rule 3): a description that names only squares
    // this thought has already said twice adds nothing a student can look at —
    // a third "g8" in one turn is the robotic line, not a new fact.
    // A habit says what to do about the squares, not what stands there; and
    // Review is the deep dive (every job of the move, its verdict and its
    // reason), where a square named by several findings is several findings
    // (danya b3, the computed-not-said list: habits, "your king on g1 is the
    // problem", "Bb3 is about as good as Bd3" were each held for naming
    // squares already named). The rule holds on the lesson and chat.
    if (!KEYED && surface !== 'review' && f.kind !== 'method' && !isStaked(f.stakes) && f.squares.length > 0 && f.squares.every((sq) => (named.get(sq) ?? 0) >= 2)) {
      held.push({ fact: f, why: 'already-said' });
      continue;
    }
    const pkg = buildVoicePackage([{ kind: 'computed', text: f.text, fen: f.fen, altFen: f.altFen, squares: f.squares, claims: ownClaims(f), lines: f.lines, proof: f.proof }], undefined, said);
    if (pkg.kept.length === 0) {
      held.push({ fact: f, why: pkg.dropped[0]?.said ? 'already-said' : 'refused' });
      continue;
    }
    const k = pkg.kept[0];
    if (!KEYED) for (const key of spokenSentenceKeys(pkg)) said.add(key);
    for (const sq of k.text.match(/\b[a-h][1-8]\b/g) ?? []) named.set(sq, (named.get(sq) ?? 0) + 1);
    kept.push({ ...f, text: k.text, lines: k.lines });
    keptVoice.push(k);
  }
  if (memory) for (const key of spokenSentenceKeys({ kept: keptVoice })) memory.keys.add(key);
  // EVERYTHING THE THOUGHT WEIGHED (the owner's drawer, `everythingEvents`).
  if (everythingListening()) {
    emitEverything({
      surface,
      door: 'composer',
      lines: [
        ...kept.map((f) => ({ computer: `${f.computer} (${f.source})`, kind: f.kind, text: f.text, said: true, why: null, fen: f.fen })),
        ...held.map((h) => ({ computer: `${h.fact.computer} (${h.fact.source})`, kind: h.fact.kind, text: h.fact.text, said: false, why: h.why, fen: h.fact.fen })),
      ],
    });
  }
  return { spoken: joinSpoken(keptVoice, relationOpeners(kept)), kept, held };
}

/** HIS JOIN WORDS, BY COMPUTED RELATION (David 2026-12-17: "cant we code how to
 *  put the sentences together to sound like him?"). Measured on 4,709 of his
 *  chess sentences against 1,770 of ours: he says "because" 9.0 times per 100
 *  sentences (ours 0.8) and "so" 13.0 (ours 10.4). A sentence whose fact the
 *  one before it CAUSES (`causeDirection`: the first fact's line changes what
 *  the second stands on) opens on a result word; one whose fact is the cause
 *  of the one before opens on "That's because". Only a computed link earns a
 *  word — two facts with no relation are never joined as cause and effect. */
const RESULT_OPENERS = ['So', 'Which means', 'So now'] as const;
export function relationOpeners(kept: readonly ThoughtFact[]): (string | null)[] {
  return kept.map((f, i) => {
    if (i === 0) return null;
    const dir = causeDirection(kept[i - 1], f);
    if (dir === 'first-causes') return rotateStem(RESULT_OPENERS, f.text.length + i);
    if (dir === 'second-causes') return "That's because";
    return null;
  });
}

/** The picture's supports: what makes a plan or a verdict right. */
const BECAUSE_COMPUTERS: ReadonlySet<string> = new Set(['pictureTarget', 'pictureCounterplay']);
/** The conclusions a because is said behind: the plan, the verdict. */
const CONCLUSION_COMPUTERS: ReadonlySet<string> = new Set(['picturePlan', 'planOfTheBoard', 'planSteps', 'pictureVerdict']);

/** Move each linked because to right behind its conclusion, in place. */
export function becauseAfterConclusion(picked: ThoughtFact[]): void {
  const becauses = picked.filter((f) => BECAUSE_COMPUTERS.has(f.computer));
  if (becauses.length === 0 || !picked.some((f) => CONCLUSION_COMPUTERS.has(f.computer))) return;
  const pic = buildPicture(picked);
  for (const b of becauses) {
    const c = picked.find((f) => CONCLUSION_COMPUTERS.has(f.computer) && isDetailOf(pic, f.id, b.id));
    if (!c) continue;
    picked.splice(picked.indexOf(b), 1);
    // Behind the conclusion and any because already moved behind it.
    let at = picked.indexOf(c) + 1;
    while (at < picked.length && BECAUSE_COMPUTERS.has(picked[at].computer) && isDetailOf(pic, c.id, picked[at].id)) at += 1;
    picked.splice(at, 0, b);
  }
}
