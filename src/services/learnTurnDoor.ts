/**
 * learnTurnDoor — the ONE place a Learn free-play turn decides what it says
 * (WO-COACH-TEACHER WO-1, David 2026-09-29: "Start the decider door").
 *
 * A Learn turn used to assemble its voice in two places inside
 * `CoachTeachPage`, each calling `buildVoicePackage` and then filtering by a
 * KIND whitelist (`DNA_VOICE_KINDS`). A whitelist of kinds cannot tell two
 * lanes of the same kind apart, and it silently dropped a whole lane that was
 * built to speak: the plan arc (2026-09-27, "There it is — … That was the
 * plan") carries kind `plan`, which the whitelist never listed, so on a real
 * 42-ply prod game it said nothing at all.
 *
 * So the unit of decision is the LANE, not the kind. Every lane that can speak
 * in Learn is declared here with the kind it speaks as, in a `Record` over the
 * union — a new lane fails to compile until someone answers for it.
 *
 * THERE ARE NO CLOSED LANES (G8.5, 2026-09-29). Five used to sit here marked
 * silent — the engine read, the eval split, the book fork, borrowed teaching,
 * the look-ahead paragraph — while their producers kept computing text nobody
 * heard. Closing a lane means deleting its producer and its row; a lane in
 * this table has a live producer (`learnTurnDoor.test.ts` holds both halves).
 * A MISSION (WO-MISSIONS-01) closes no lane: while it owns a turn the door
 * holds every lane it is offered and says why on the row (`mission`). A Learn
 * FOCUS game is no longer silent here (David 2026-10-30: "Free play also. One
 * voice"): the door decides its turns, and holds only what points at a chance
 * the student has on the board they move on next (`names-chance`) — the focus
 * asks them to find it.
 *
 * Slice 1 (this file): route + record, behaviour-preserving. Ordering and dedupe are still
 * `buildVoicePackage`'s. Picking ONE lead per turn is the next slice.
 */
import { cutMarksWithWords } from './markAnchors';
import { fadeText, fadeLevelOf, type FadeLevels } from './fadeText';
import { shortenLevel } from './recordShortening';
import { isProof, type FactProof, type Proof } from './proof';
import { emitLearnTurn, type LadderState, type LearnDecision, type LearnTurnTag, type PriceSearch, type WhyUnitState } from './coachDecisionEvents';
import { emitEverything, everythingListening } from './everythingEvents';
import { COMPUTER_ROLES, saidBeforeTheMove } from './computerRoles';
import { buildVoicePackage, joinSpoken, type SpokenLine, type VoiceFact, type VoiceFactKind, type VoicePackage } from './voicePackage';

import { costStakes, stakeValue, stakeBar, isStaked, type Stakes } from './factStakes';

/** A pawn at stake, landing now — the door's "important" bar. */
const PAWN_AT_STAKE = stakeBar(1);
import { sameClaim, claimFamily } from './factSelector';
import type { FacetRole, FactKind } from './reviewFacetRank';
import { isCoachFactKind, LOCAL_THREAD, placeFact, stakesOf, stepOf, type CoachFact, type CoachFactKind, type ComputerName, type HeldForm } from './coachFact';
import { BOARD_COMPUTERS } from './boardComputers';
import { THOUGHT_ORDER, type ThoughtStep } from './thoughtComposer';
import { classifyPhase, isEndgameByMaterial } from './gamePhaseService';
import { learnedRate, learnedLead, learnedOutOfPhase, type FactMoment } from './deciderWeights';
import { turnPartOf, isMoment, type CoachMoment, type TurnPart } from './coachMoment';
import type { GamePhase } from '../types';
import { STORY_KIND, type StoryBeat } from './openingStory';
import type { ThreadLine } from './gameStory';
import { samePosition } from '../utils/samePosition';
import { laneMaySpeak } from './turnSlots';
import type { FocusId } from '../coach/focus/focusCard';
import { averageWordsOf } from './writerRegister';
export { buildVoicePackage, describeVoicePackage, keptLines, markableSquares, spokenSentenceKeys } from './voicePackage';
export type { SpokenLine } from './voicePackage';
export type { VoicePackage, VoiceFactKind } from './voicePackage';
export type { FactStakes } from './factStakes';

/** Why the door held a lane on a turn. */
type HoldReason = 'stale-board' | 'not-in-slot' | 'ladder-owns' | 'why-unit' | 'mission' | 'quiet-turn' | 'names-chance' | 'names-move' | 'held-this-turn' | 'lane-said' | 'mate-turn' | 'verdict-turn' | 'mid-exchange' | 'danger-waits' | 'subsumed' | 'restates' | 'off-topic' | 'same-step' | 'second-thought' | 'marginal' | 'contradicts' | 'out-of-phase' | 'price-unsettled' | 'one-method';

/** WHO OWNS THE VOICE OF THIS TURN (WO-MISSIONS-01, WO-LEARN-FOCUS-01).
 *  - `open`: no focus, no mission — the door decides.
 *  - `mission`: a Campaign mission owns the game. The door speaks NOTHING and
 *    holds every lane it was offered with reason `mission` — a recorded
 *    decision, not a gap; the mission's lines go through its runner.
 *  - `focus:<id>`: a Learn focus game. The door decides as when open (David
 *    2026-10-30: the matrix is the one voice; the focus keeps its chances,
 *    rung, pause and record, and speaks its own clue on a miss), holding what
 *    points at the student's own chance (`ChanceHold`). Lines OUTSIDE the door
 *    stay held in a focus game (`learnVoice`, channel `free-play`).
 *  REQUIRED at both production doors (`coachTurn`, `decidePhaseWave`). */
export type VoiceOwner = 'open' | 'mission' | `focus:${FocusId}`;

/** THE STUDENT'S OWN CHANCE ON THE BOARD THEY MOVE ON NEXT (a Learn focus
 *  game, David 2026-11-05: the coach "stays quiet about the student's own
 *  chances until they've moved, so they still have to find them"). Read off
 *  the focus's chances in the exploit seat (`FocusChance`, the piece, the
 *  targets, the answer's squares). A fact that touches them waits until the
 *  student has moved — unless it is a danger to the student, which always
 *  speaks; a forced mate for the student waits with it. Null when there is no
 *  such chance, or no focus. REQUIRED at both production doors. */
export interface ChanceHold {
  /** THE BOARD THE CHANCES ARE ON (REQUIRED). A fact's square points at a
   *  chance only when it holds the same thing on the fact's own board as on
   *  this one: the explanation of a miss is about the board BEFORE the reply,
   *  and a square shared with a new chance after it is another piece (prod
   *  focus audit 2026-11-09, …Qd7 planted, Rf1 missed Nxd7: "your knight on
   *  e5" was held because their recapture on e5 was the next chance). */
  fen: string;
  squares: readonly string[];
  /** The chance is a forced mate for the student. */
  mate: boolean;
  /** They threaten mate (a defend-seat chance): a fact staked on their mate
   *  waits too (WO-LEARN-SWING-01 P1). */
  theirMate: boolean;
}

/** The AVERAGE a Learn turn is held to (CLAUDE.md WHY standard measure 4) —
 *  the scale of the marginal bar, never a limit. */
const TURN_WORD_TARGET = averageWordsOf('learn');

/** What stands on `square` in `fen`: its FEN letter ('N', 'p' …), '' when
 *  empty, null when the board or square cannot be read. */
function occupantOf(fen: string, square: string): string | null {
  if (!/^[a-h][1-8]$/.test(square)) return null;
  const rows = fen.split(' ')[0]?.split('/');
  if (rows?.length !== 8) return null;
  const file = square.charCodeAt(0) - 97;
  let x = 0;
  for (const ch of rows[8 - Number(square[1])]) {
    if (ch >= '1' && ch <= '8') { x += Number(ch); if (x > file) return ''; continue; }
    if (x === file) return ch;
    x += 1;
  }
  return null;
}

/** The square holds the same thing on one of the fact's boards as on the
 *  chance's board — the same piece of the same side, or empty on both. An
 *  unreadable board reads as the same, so the hold stays. */
/** The squares whose occupant changed between two boards — the move that
 *  separates them (two squares; four for castling, three for en passant). A
 *  fact on these squares is about the move just played: on 87 hand-labelled
 *  notes of his, a fact touching the move was his idea twice as often as the
 *  rest (26% against 12%), and leading with it took his first idea from 15 to
 *  29 of 87 (`thoughtComposer.touchesMove`). */
export function squaresChanged(before: string, after: string): ReadonlySet<string> {
  const grid = (fen: string): string[] => {
    const out: string[] = [];
    for (const row of (fen.split(' ')[0] ?? '').split('/')) {
      for (const ch of row) {
        if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i += 1) out.push('');
        else out.push(ch);
      }
    }
    return out;
  };
  const a = grid(before);
  const b = grid(after);
  const changed = new Set<string>();
  if (a.length !== 64 || b.length !== 64) return changed;
  for (let i = 0; i < 64; i += 1) {
    if (a[i] !== b[i]) changed.add(`${'abcdefgh'[i % 8]}${8 - Math.floor(i / 8)}`);
  }
  return changed;
}

function sameOccupant(square: string, factBoards: readonly string[], chanceFen: string): boolean {
  const there = occupantOf(chanceFen, square);
  if (there === null) return true;
  return factBoards.some((b) => { const here = occupantOf(b, square); return here === null || here === there; });
}

export type LearnLane =
  // ── the instant wave, spoken with the coach's reply ──
  | 'tactic'
  | 'prophylaxis'
  | 'threat'
  | 'dangerLevels'
  | 'playedConcept'
  | 'commentary'
  | 'behavior'
  | 'openingIdea'
  | 'openingIdentity'
  // ── the opening's story (`openingStory`), one lane per place in the turn ──
  | 'openingRoads'
  | 'openingChoice'
  | 'openingCost'
  | 'openingTheirs'
  | 'openingStory'
  | 'positional'
  // ── the late wave, spoken when the engine read settles ──
  | 'opening'
  | 'structure'
  | 'pieceQuality'
  | 'register'
  | 'gap'
  | 'positionFacts'
  | 'priorityFirst'
  | 'rejectedTempting'
  | 'bookMove'
  /** Opening theory, calculated (`openingTheory.ts`): main move, other tries, reply, score. */
  | 'openingTheory'
  /** What a move stops, the order it keeps, the line it cuts (gaps B1-B3). */
  | 'moveGains'
  /** A known mistake or trap either side just played (the club index). */
  | 'knownSlip'
  | 'planArc'
  | 'drawback'
  | 'mistake'
  | 'coachMistake'
  | 'fundamental'
  | 'movePoint'
  | 'foundMove'
  | 'heldMove'
  | 'slipAnswer'
  | 'moveIntent'
  | 'moveOrder'
  | 'theirMoveCost'
  | 'recapture'
  | 'kingAttack'
  | 'ruleException'
  | 'falseAlarm'
  | 'threatAnswer'
  | 'pushOrHold'
  | 'causalChain'
  | 'kingSafety'
  | 'phase'
  | 'character'
  | 'theirPurpose'
  | 'chainLever'
  | 'openCentre'
  | 'kingDefender'
  | 'closedCentreKick'
  | 'theirIntent'
  | 'tempo'
  | 'fileRace'
  | 'stalemate'
  | 'countMethod'
  | 'timing'
  | 'checkMethod'
  | 'trade'
  | 'kneeJerk'
  | 'blunderCheck'
  // THE MISTAKE'S HABIT — the fundamental's how, or the slip question — said
  // after the loss it is about (WO-ONE-COACH-01; the mistake turn David locked
  // 2026-10-20: what the move allowed, what the better move did, the habit).
  | 'mistakeHabit'
  | 'autopilot'
  | 'keepPressing'
  | 'pawnEnding'
  | 'strongChoice'
  // ── batch 1: opening equivalence, order and timing (`orderTeaching`) ──
  | 'openingEquivalence'
  | 'tradeLedger'
  | 'notYetPlayed'
  | 'holdResource'
  | 'captureChoice'
  | 'kickMap'
  | 'breakRace'
  | 'patternFails'
  | 'structureJudgement'
  // ── memory: this position, from the student's own games ──
  | 'lastTimeHere'
  | 'sameAsLastTime'
  // ── the king walked by hand (kingWalk, his Scotch Gambit game 2026-11-04) ──
  | 'kingSquares'
  | 'kingWalk'
  | 'keptHome'
  | 'kingRule'
  // ── the reply tree (ifTheyPlay, his "if they X, you play Y") ──
  | 'ifTheyPlay'
  // ── the bait (baitSet, WO-COACH-NEXT-TO-YOU-01 C4: induce mistakes) ──
  | 'baitSet'
  // ── the moves a player weighs (weighedMoves, 2026-11-05) ──
  | 'temptingRefuted'
  | 'alsoGood'
  | 'squareChoice'
  // ── the teaching moves' new computers (2026-11-05) ──
  | 'pawnBreak'
  | 'oppositeBishops'
  // ── the plan's next steps and compensation (2026-11-12) ──
  | 'planSteps'
  | 'compensation'
  // ── ONE COACH (David 2026-11-17: "all computers feed the coach to all
  //    surfaces. It's only the narrations that differ"): the shared fact set
  //    the lesson, Review and chat read (`moveThoughtFacts`), said in Learn
  //    for the computers Learn's own lanes do not run. Each fact keeps its
  //    own kind, so the door places it as it places the same fact elsewhere.
  | 'thought';

/** Lanes at or below this lead DESCRIBE the board (commentary, behaviour,
 *  the positional read, structure, piece quality) — the tier the scoreboard
 *  found we over-say. */
const DESCRIPTION_LEAD = 40;

interface LaneRule {
  /** THE KIND OF FACT THE LANE SAYS (WO-STORY-MATRIX-01 P1-4, REQUIRED): its
   *  step is read from the one group table (`FACT_GROUP[factKind]`), never
   *  from a lane table of its own. A lane fed by a registry computer takes
   *  that computer's kind, a story lane its beats' kind (`STORY_KIND`). */
  factKind: FactKind;
  /** The kind the package ranks it as. */
  kind: VoiceFactKind;
  /** What the lane teaches, in one line. */
  why: string;
  /** How strongly it claims the LEAD of a turn (WO-1b). Higher leads. The order
   *  is his: what is urgent, then what just happened, then what a move is FOR,
   *  and the board DESCRIPTION last — the scoreboard (2026-09-29) found we
   *  describe the board where he explains the move. */
  lead: number;
  /** Rides every turn it has something, whatever leads — the safety floor
   *  (a threat or a hanging piece is never held behind a "why?") and the
   *  once-only opening name. */
  always?: true;
}

/** A lane's place in the DNA beat. */
type DnaBeat = 'name' | 'affirm' | 'but' | 'refute' | 'their' | 'point' | 'verdict' | 'now';
const BEAT_ORDER: Record<DnaBeat, number> = { name: 0, affirm: 1, but: 2, refute: 3, their: 4, point: 5, verdict: 6, now: 7 };

/** Every lane answers where it sits in the DNA beat — a new lane fails to
 *  compile until it does. */
export const DNA_BEAT: Record<LearnLane, DnaBeat> = {
  opening: 'name', openingIdentity: 'name',
  // The opening's story sits where each beat belongs in the turn: what the
  // student chose and what it costs with their move, what they set up in their
  // beat, the coming game's plan with the ideas, and the crossroads in front of
  // the student last — it is about the move they are about to make.
  openingChoice: 'affirm', openingCost: 'but', openingTheirs: 'their', openingStory: 'point', openingRoads: 'now',
  foundMove: 'affirm', heldMove: 'affirm', slipAnswer: 'affirm', movePoint: 'affirm', moveIntent: 'affirm', recapture: 'affirm', kingAttack: 'affirm',
  ruleException: 'affirm', fileRace: 'affirm', trade: 'affirm', timing: 'affirm', strongChoice: 'affirm',
  falseAlarm: 'affirm', tempo: 'affirm', pushOrHold: 'affirm',
  mistake: 'but', drawback: 'but', fundamental: 'but', register: 'but', rejectedTempting: 'but', kneeJerk: 'but', bookMove: 'but', openingTheory: 'but', moveGains: 'but', knownSlip: 'but',
  // The blunder check names the piece the move lost — the verdict's reason, so
  // it is the verdict's beat and rides a verdict turn (Learn audit 2026-10-14:
  // "e6 was a blunder — it cost three or four points" spoke, its reason held).
  blunderCheck: 'but', countMethod: 'but', mistakeHabit: 'but',
  moveOrder: 'refute', causalChain: 'refute',
  theirPurpose: 'their', theirIntent: 'their', theirMoveCost: 'their', coachMistake: 'their', gap: 'their',
  tactic: 'point', playedConcept: 'point', planArc: 'point', structureJudgement: 'point', openingIdea: 'point', structure: 'point', pieceQuality: 'point',
  positionFacts: 'point', commentary: 'point', positional: 'point', kingSafety: 'point',
  behavior: 'point',
  phase: 'verdict', character: 'verdict',
  threat: 'now', dangerLevels: 'now', threatAnswer: 'now', prophylaxis: 'now', chainLever: 'now', openCentre: 'now', kingDefender: 'their', closedCentreKick: 'their', priorityFirst: 'now',
  checkMethod: 'now', stalemate: 'now', autopilot: 'now', keepPressing: 'now', pawnEnding: 'now',
  openingEquivalence: 'name', tradeLedger: 'affirm', notYetPlayed: 'affirm', holdResource: 'affirm', captureChoice: 'affirm',
  breakRace: 'affirm', kickMap: 'point', patternFails: 'refute',
  lastTimeHere: 'affirm', sameAsLastTime: 'but',
  kingSquares: 'affirm', keptHome: 'affirm', kingWalk: 'point', kingRule: 'point',
  ifTheyPlay: 'point',
  baitSet: 'point',
  temptingRefuted: 'refute', alsoGood: 'affirm', squareChoice: 'affirm',
  pawnBreak: 'point',
  oppositeBishops: 'verdict',
  planSteps: 'point',
  compensation: 'verdict',
  thought: 'point',
};


/** THE THOUGHT (WO-THINK-01, David 2026-10-29: "the coach thinks out loud for
 *  the student, the way Danya does … One thread, never a stack"). A Learn turn
 *  is ONE thought, said in his order, each step saying one thing:
 *    danger  — what is attacked on the board right now (always first);
 *    name    — the opening, once;
 *    yours   — what the student's move changed: its reason, or on a slip the
 *              verdict and why it cost;
 *    theirs  — what their reply changed: its reason, or their slip;
 *    choices — the moves the student would weigh now and why each falls short;
 *    notYet  — "not yet, first this";
 *    board   — the idea on the board: the tactic, the plan, the structure;
 *    verdict — what the position is about now;
 *    habit   — the habit that finds it next time.
 *  The DNA beat stays the record's vocabulary (audits read it); this is the
 *  order the turn is SAID in and the unit the door picks one fact from. */
// The steps and their order live with the one composer (`thoughtComposer`),
// so Learn, Review, lessons and chat say a thought in one order.
export { THOUGHT_ORDER, type ThoughtStep } from './thoughtComposer';
/** The steps that carry the turn's one idea for the move to come — one thread
 *  across them: the most valuable leads, and another speaks only as its
 *  support (it shares a square) or as news in its own right (real stakes). */
export const CORE_STEPS: ReadonlySet<ThoughtStep> = new Set<ThoughtStep>(['choices', 'notYet', 'board']);

/** The step a fact says: its own kind for the lanes that carry many kinds,
 *  else its lane's — both read from the one group table (`FACT_GROUP`,
 *  WO-STORY-MATRIX-01 P1-4). A lane is placed by what it is ABOUT: the move
 *  just played (yours / theirs), the move to come (choices / notYet), the
 *  board. */
export function thoughtStepOf(lane: LearnLane, factKind?: string): ThoughtStep {
  return stepOf(laneKind(lane, factKind), 'student');
}

/** An answer the coach owes — a question posed, then answered once the
 *  student played — wins its step over any other reason for the move. */
const OWED_ANSWER: ReadonlySet<LearnLane> = new Set<LearnLane>(['heldMove', 'slipAnswer']);
/** THE FALLBACK REASON for a move — what it does on the board, said only when
 *  no sharper computer had a reason (the board teacher for yours, the board
 *  job for theirs): it ranks last in the move's one reason. */
function fallbackReason(claims: readonly string[] | undefined): boolean {
  return !!claims?.some((c) => c.startsWith('board-teacher:') || c.startsWith('their-board:'));
}
/** Steps whose facts still speak on a verdict turn whatever their stakes: the
 *  slip itself and its reasons, and the habit that catches it. A danger speaks
 *  there only when it costs something now (`presentDanger`, OS-1 replay
 *  2026-10-19): "No rush yet" waits for a calm move. */
const VERDICT_TURN_STEPS: ReadonlySet<ThoughtStep> = new Set<ThoughtStep>(['yours', 'habit']);

/** THE TURN'S MOMENT — WHEN LEARN SPEAKS AT ALL (David 2026-11-18: "So learn
 *  narrations are needed only when the player makes an error of some kind …
 *  And it knows when not to say anything. Like a chess coach." → "Or it can
 *  be used to reenforce proper move behavior" → "It gets more quiet if you
 *  make all the right moves. But it speaks on errors"). A turn is a
 *  CORRECTION when the grade fired at the student's bar (its said slip, or the
 *  verdict / blunder-check fact the grade made), a DECISION when the move was
 *  right at a real decision (`LearnTurnTag.decision`), and QUIET otherwise. A
 *  quiet turn says only what speaks at any moment (`speaksAnyMoment`); a
 *  decision turn adds the move's one reason. A turn with no tag (a bare door
 *  in a test) is not gated. */
export type LearnMoment = 'correction' | 'decision' | 'quiet';
const CORRECTION_LANES: ReadonlySet<LearnLane> = new Set<LearnLane>(['mistake', 'blunderCheck']);
export function learnMoment(turn: LearnTurnTag | null, facts: readonly LaneFact[]): LearnMoment | null {
  if (!turn) return null;
  if (turn.slipCp !== null || facts.some((f) => CORRECTION_LANES.has(f.lane) && f.text.trim() !== '')) return 'correction';
  return turn.decision !== null ? 'decision' : 'quiet';
}
/** What speaks at any moment: the phase change and what the game is now
 *  about, their new plan once it emerges, the only-move moment ("slow down"),
 *  the stalemate a winning student is one move from giving, and the opening's
 *  name (David 2026-11-21: "No opening identified in learn?" — a game of book
 *  moves is all quiet turns; the lane says the name once when it is known and
 *  once more where the game leaves book, `openingAnnouncement`). */
function speaksAnyMoment(f: LaneFact): boolean {
  if (f.lane === 'phase' || f.lane === 'character' || f.lane === 'stalemate' || f.lane === 'opening') return true;
  if (f.lane === 'planArc') return f.claims.some((c) => /^plan:(?!student:)[^:]+:[^:]+:emerge$/.test(c));
  return f.kind === 'key-moment';
}
/** The lanes that ARE a right move's reinforcement: the only move found, the
 *  held move answered, the opponent's slip punished. */
const DECISION_LANES: ReadonlySet<LearnLane> = new Set<LearnLane>(['foundMove', 'heldMove', 'slipAnswer']);
/** 🔒 THE MOMENT LOCK IS ON (COACH-PERSONA §3, David 2026-12-17: "build
 *  it"). Learn speaks after the move on three kinds of turn only: a mistake at
 *  the student's level (the ladder), a real decision answered well (its one
 *  reason and the process praise), and a turning point (the any-moment lanes:
 *  the phase, their new plan, an only-move moment, the opening's name). A calm
 *  move is quiet. Gate: `learnMoment.test.ts`. */
export const LEARN_MOMENT_LOCK = true;

/** Does a fact speak on this turn's moment? On a correction every fact goes
 *  on to the verdict turn's own holds; on a decision the move's reason (its
 *  one slot) and the reinforcement lanes; on a quiet turn only what speaks at
 *  any moment. */
/** THE LEARN SLOTS (fix A, `turnSlots.ts`, COACH-PERSONA §3): which slot of
 *  this turn's shape a fact fills, or null (held as not-in-slot). One fact a
 *  slot, ranked by its stakes INSIDE the slot only (fix B). The correction's
 *  own words — their move, what your move allowed, the habit — are the
 *  mistake ladder's (`mistakeLadder.correctionSlots`); here the door fills
 *  the slots its lanes carry. */
export type LearnSlot = 'frame' | 'turningPoint' | 'theirMove' | 'allowed' | 'danger' | 'habit' | 'why';
/** ONE PRODUCER PER SLOT (fix C). On a correction turn their move, what your
 *  move allowed and the habit are the mistake ladder's slots
 *  (`mistakeLadder.correctionSlots`); on a decision the move's why is the why
 *  unit (`whyUnit.decisionWhy`, said by the mistake turn) — but ONLY when the
 *  unit was actually built (`LearnTurnTag.whyUnit === 'built'`). A decision
 *  whose unit recorded a reason (no-cause, no-contrast, …) has no one else
 *  saying its why, so the door's own why lanes fill the slot as before. A lane
 *  that would fill an owned slot is held `ladder-owns` / `why-unit`. The same
 *  holds for the ladder: its slots are owned only while the ladder was not
 *  ruled out (`LearnTurnTag.ladder !== 'none'`); `whyUnitBuilt` is the
 *  moment's producer flag — the ladder on a correction, the unit on a
 *  decision. */
export function ownedSlots(moment: LearnMoment, whyUnitBuilt: boolean): ReadonlySet<LearnSlot> {
  if (moment === 'correction' && whyUnitBuilt) return new Set<LearnSlot>(['theirMove', 'allowed', 'habit']);
  if (moment === 'decision' && whyUnitBuilt) return new Set<LearnSlot>(['why']);
  return new Set<LearnSlot>();
}
export function ownedHold(f: LaneFact, moment: LearnMoment, whyUnitBuilt: boolean): 'ladder-owns' | 'why-unit' | null {
  const sl = rawSlotOf(f, moment);
  if (sl === null || !ownedSlots(moment, whyUnitBuilt).has(sl)) return null;
  return moment === 'correction' ? 'ladder-owns' : 'why-unit';
}
export function learnSlotOf(f: LaneFact, moment: LearnMoment, whyUnitBuilt: boolean): LearnSlot | null {
  const sl = rawSlotOf(f, moment);
  return sl !== null && ownedSlots(moment, whyUnitBuilt).has(sl) ? null : sl;
}
function rawSlotOf(f: LaneFact, moment: LearnMoment): LearnSlot | null {
  if (f.lane === 'opening') return 'frame';
  if (speaksAnyMoment(f)) return 'turningPoint';
  if (moment === 'correction') {
    if (f.step === 'habit' || f.lane === 'mistakeHabit') return 'habit';
    // The verdict and its reasons — what the move cost or allowed (the 'but'
    // beats): one cause speaks, the worth most by its own stakes.
    if (CORRECTION_LANES.has(f.lane) || DNA_BEAT[f.lane] === 'but') return 'allowed';
    // What is on the board NOW after their reply — a threat, their tactic, a
    // mate — is the danger the correction must still answer.
    if (DANGER_LANES.has(f.lane) || f.lane === 'tactic' || !!(isStaked(f.stakes) ? f.stakes.mate : undefined)?.forced) return 'danger';
    if (f.step === 'theirs' || DNA_BEAT[f.lane] === 'their') return 'theirMove';
    return null;
  }
  if (moment === 'decision') {
    if (f.step === 'theirs' || DNA_BEAT[f.lane] === 'their') return 'theirMove';
    if (DECISION_LANES.has(f.lane) || (f.step === 'yours' && DNA_BEAT[f.lane] !== 'but')) return 'why';
    return null;
  }
  return null;
}
/** Does a fact speak on this turn's moment at all? Exactly when it fills one
 *  of the moment's slots (fix A): the moment rule and the slots are one table. */
export function speaksOnMoment(f: LaneFact, moment: LearnMoment, whyUnitBuilt: boolean): boolean {
  return learnSlotOf(f, moment, whyUnitBuilt) !== null;
}

/** WHICH LANE CARRIES EACH BEAT OF THE OPENING'S STORY — the lane is the beat's
 *  place in the turn. A new beat fails to compile until it is placed. */
export const STORY_LANE: Record<StoryBeat, LearnLane> = {
  fork: 'openingRoads',
  identity: 'openingIdentity',
  'branch-choice': 'openingChoice',
  'structure-paid': 'openingChoice',
  'structure-cost': 'openingCost',
  'their-setup': 'openingTheirs',
  consequence: 'openingTheirs',
  character: 'openingStory',
  'key-break': 'openingIdea',
  'horizon-plan': 'openingStory',
};
/** The story's lanes — knowledge about the opening, which waits while a trade
 *  is in progress (the spoken name is not one of them). */
const STORY_LANES: ReadonlySet<LearnLane> = new Set(Object.values(STORY_LANE));

/** WHERE A LANE BELONGS IN THE GAME (David 2026-10-19: "the computed
 *  narrations are not focused on providing specific narrations in that phase
 *  of the game"). In an ending (`isEndgameByMaterial`, the one definition) the
 *  why of a move is kings, passers, rooks and technique — so a lane about the
 *  opening, castling, a middlegame structure or an attack on a sheltered king
 *  has nothing to say there, and the door holds it. Every lane answers; a new
 *  lane fails to compile until it does.
 *  - `any`: true in every phase;
 *  - `not-ending`: opening and middlegame only. */
type LanePhase = 'any' | 'not-ending';
/** A lane fed by one registry computer takes that computer's phase column
 *  (`BOARD_COMPUTERS[id].phase`, WO-STORY-MATRIX-01 P1-4) — never a second
 *  answer here. */
const phaseOfComputer = (phase: ReadonlySet<string>): LanePhase => (phase.has('any') || phase.has('endgame') ? 'any' : 'not-ending');
const STORY_PHASE = phaseOfComputer(BOARD_COMPUTERS.openingStory.phase);
export const LANE_PHASE: Record<LearnLane, LanePhase> = {
  tactic: 'any', prophylaxis: phaseOfComputer(BOARD_COMPUTERS.prophylaxis.phase), chainLever: 'not-ending', openCentre: 'not-ending', kingDefender: 'any', closedCentreKick: 'not-ending', threat: 'any', dangerLevels: 'any', playedConcept: 'any',
  commentary: 'not-ending', behavior: 'not-ending', positional: 'not-ending',
  openingIdea: STORY_PHASE, openingIdentity: STORY_PHASE, openingEquivalence: 'not-ending',
  openingRoads: STORY_PHASE, openingChoice: STORY_PHASE, openingCost: STORY_PHASE, openingTheirs: STORY_PHASE, openingStory: STORY_PHASE,
  opening: 'not-ending', bookMove: phaseOfComputer(BOARD_COMPUTERS.bookMove.phase), openingTheory: phaseOfComputer(BOARD_COMPUTERS.openingTheory.phase), moveGains: 'any', knownSlip: 'any',
  lastTimeHere: phaseOfComputer(BOARD_COMPUTERS.lastTimeHere.phase), sameAsLastTime: phaseOfComputer(BOARD_COMPUTERS.lastTimeHere.phase),
  tempo: 'not-ending', notYetPlayed: 'not-ending', holdResource: 'not-ending',
  structure: 'not-ending', kingSafety: 'not-ending', kingAttack: 'not-ending',
  pieceQuality: 'any', register: 'any', gap: 'any', positionFacts: 'any', priorityFirst: phaseOfComputer(BOARD_COMPUTERS.priorityFirst.phase), rejectedTempting: 'any',
  planArc: 'any', drawback: 'any', mistake: 'any', coachMistake: 'any', fundamental: 'any', movePoint: 'any',
  foundMove: 'any', heldMove: 'any', slipAnswer: 'any', moveIntent: 'any', moveOrder: phaseOfComputer(BOARD_COMPUTERS.enablingMove.phase), theirMoveCost: 'any',
  recapture: 'any', ruleException: 'any', falseAlarm: 'any', threatAnswer: 'any', pushOrHold: 'any', causalChain: 'any',
  phase: 'any', character: 'any', theirPurpose: 'any', theirIntent: 'any', fileRace: 'any', stalemate: 'any',
  countMethod: phaseOfComputer(BOARD_COMPUTERS.countMethod.phase), timing: 'any', checkMethod: 'any', trade: 'any', kneeJerk: 'any', blunderCheck: 'any', mistakeHabit: 'any',
  autopilot: 'any', keepPressing: 'any', pawnEnding: 'any', strongChoice: 'any', tradeLedger: 'any',
  captureChoice: 'any', kickMap: 'any', breakRace: 'any', patternFails: 'any', structureJudgement: 'any',
  kingSquares: phaseOfComputer(BOARD_COMPUTERS.kingSquares.phase), kingWalk: phaseOfComputer(BOARD_COMPUTERS.castleByHand.phase),
  keptHome: phaseOfComputer(BOARD_COMPUTERS.keptHome.phase), kingRule: phaseOfComputer(BOARD_COMPUTERS.kingFromCentre.phase),
  ifTheyPlay: phaseOfComputer(BOARD_COMPUTERS.ifTheyPlay.phase),
  baitSet: phaseOfComputer(BOARD_COMPUTERS.baitSet.phase),
  temptingRefuted: phaseOfComputer(BOARD_COMPUTERS.temptingRefuted.phase), alsoGood: phaseOfComputer(BOARD_COMPUTERS.alsoGood.phase),
  squareChoice: phaseOfComputer(BOARD_COMPUTERS.squareChoice.phase),
  pawnBreak: phaseOfComputer(BOARD_COMPUTERS.pawnBreak.phase),
  oppositeBishops: phaseOfComputer(BOARD_COMPUTERS.oppositeBishops.phase),
  planSteps: phaseOfComputer(BOARD_COMPUTERS.planSteps.phase),
  compensation: phaseOfComputer(BOARD_COMPUTERS.compensation.phase),
  thought: 'any',
};

/** Is this lane's fact out of place on this board? */
export function laneOutOfPhase(lane: LearnLane, fen: string): boolean {
  if (LANE_PHASE[lane] === 'any') return false;
  try { return isEndgameByMaterial(fen); } catch { return false; }
}

/** THE KIND OF MOMENT A FACT IS SAID IN, as he speaks (`deciderWeights`):
 *  after the student's own move (its step is theirs to make) or after their
 *  reply, in the phase the ONE classifier reads off the board. */
const PHASE_OF_BOARD = new Map<string, GamePhase>();
function phaseOfBoard(fen: string): GamePhase {
  const known = PHASE_OF_BOARD.get(fen);
  if (known) return known;
  let phase: GamePhase = 'middlegame';
  try { phase = classifyPhase(fen, { fullMove: Number(fen.split(' ')[5]) || 1 }); } catch { /* the middlegame read */ }
  if (PHASE_OF_BOARD.size > 256) PHASE_OF_BOARD.clear();
  PHASE_OF_BOARD.set(fen, phase);
  return phase;
}
function momentOf(f: { step: ThoughtStep; fen: string }): FactMoment {
  return { seat: f.step === 'yours' ? 'own' : 'theirs', phase: phaseOfBoard(f.fen) };
}

/** A FACT'S LEAD WHEN IT CARRIES NO STAKES (2026-11-05): how often he makes its
 *  teaching move in this kind of moment, fitted on his games — the lane's own
 *  number only for a kind that makes no teaching move he is measured on. This
 *  is what ranks a plan against a structure read against a square choice: the
 *  turn's lead, a step's one slot and the word budget all read it. */
export function leadOf(f: LaneFact): number {
  const r = learnedRate(f.kind, momentOf(f));
  return r === null ? LEARN_LANES[f.lane].lead : learnedLead(r);
}
/** Where a fact's worth came from (the decision row's `worthFrom`). */
function worthSource(f: LaneFact): 'learned' | 'lane' | 'stake' {
  if (stakeValue(f.stakes) !== null) return 'stake';
  return learnedRate(f.kind, momentOf(f)) === null ? 'lane' : 'learned';
}

/** Out of phase: he essentially never makes this fact's teaching move in this
 *  phase (`learnedOutOfPhase`); the lane's own phase rule for a kind he is not
 *  measured on. */
function factOutOfPhase(f: LaneFact): boolean {
  return learnedOutOfPhase(f.kind, momentOf(f)) ?? laneOutOfPhase(f.lane, f.fen);
}

export const LEARN_LANES: Record<LearnLane, LaneRule> = {
  // ── the teaching moves' new computers (2026-11-05): said about the move
  // just played, either seat — the break and what it is for. ──
  pawnBreak: { factKind: BOARD_COMPUTERS.pawnBreak.kind, kind: 'computed', why: 'the pawn break and what it is for — the pawn it strikes, the file it opens for the rooks, the bishop it frees', lead: 58 },
  oppositeBishops: { factKind: BOARD_COMPUTERS.oppositeBishops.kind, kind: 'computed', why: 'opposite-coloured bishops and what they mean with what is left — the attacker\'s game with heavy pieces on, the drawish ending without', lead: 56 },
  planSteps: { factKind: BOARD_COMPUTERS.planSteps.kind, kind: 'computed', why: 'the plan\'s next quiet steps off the engine\'s line and what ties them — a square they aim at, a break, castling to finish', lead: 50 },
  compensation: { factKind: BOARD_COMPUTERS.compensation.kind, kind: 'computed', why: 'a side down material and still level or better, with the board reason that pays for it', lead: 52 },
  thought: { factKind: 'concept', kind: 'computed', why: 'the shared fact set every surface reads (moveThoughtFacts), for the computers Learn\'s own lanes do not run — each fact placed by its own kind', lead: 50 },
  // ── the moves a player weighs (weighedMoves, 2026-11-05): said about the
  // move just played — the natural move that fails, with its line; the move
  // of the same worth and the board's difference (held while it may still be
  // the student's to play); the piece's other squares and what goes wrong. ──
  temptingRefuted: { factKind: BOARD_COMPUTERS.temptingRefuted.kind, kind: 'computed', why: 'the natural move a player weighs here that fails, with the engine line that refutes it', lead: 68 },
  alsoGood: { factKind: BOARD_COMPUTERS.alsoGood.kind, kind: 'computed', why: 'two moves of the same worth and the one thing the board shows between them', lead: 52 },
  squareChoice: { factKind: BOARD_COMPUTERS.squareChoice.kind, kind: 'computed', why: 'which square for the piece: its other squares a player weighs, and what goes wrong on each', lead: 60 },
  // ── the king walked by hand (kingWalk, his Scotch Gambit game 2026-11-04) ──
  kingSquares: { factKind: BOARD_COMPUTERS.kingSquares.kind, kind: 'computed', why: 'in check with only king moves: the squares that walk into a forced mate, and the one chosen', lead: 70 },
  kingWalk: { factKind: BOARD_COMPUTERS.castleByHand.kind, kind: 'plan', why: 'a king that lost castling walked to safety by hand: the plan, the square cleared for it, each step, the walk done', lead: 66 },
  keptHome: { factKind: BOARD_COMPUTERS.keptHome.kind, kind: 'computed', why: 'a bishop left home on purpose while the king walks: it blocks the check they can give', lead: 62 },
  kingRule: { factKind: BOARD_COMPUTERS.kingFromCentre.kind, kind: 'computed', why: 'the rule of thumb on a king walked out of the centre: further from the centre is safer', lead: 45 },
  // ── the reply tree (ifTheyPlay, his "if they X, you play Y") ──
  ifTheyPlay: { factKind: BOARD_COMPUTERS.ifTheyPlay.kind, kind: 'computed', why: 'the replies they were likely to play at this level and the answer each one met, proven by its own line', lead: 58 },
  // The bait: the student's sound move set a trap the likely reply walks into.
  baitSet: { factKind: BOARD_COMPUTERS.baitSet.kind, kind: 'computed', why: 'the trap the student\'s sound move set: the reply many players at this level choose, and what it loses', lead: 64 },
  // ── batch 1 (opening equivalence, order and timing) ──
  // The named opening this board is with moves thrown in or the colours
  // reversed — rides with the name, said once a game.
  openingEquivalence: { factKind: 'equivalence', kind: 'computed', why: 'the named opening this board is, with a move each thrown in or the colours reversed', lead: 44, always: true },
  tradeLedger: { factKind: 'trade', kind: 'computed', why: 'the trade, counted in moves: their recapturing piece had already moved, or their much-moved piece went for a fresh one', lead: 67 },
  notYetPlayed: { factKind: 'not-yet', kind: 'computed', why: 'development first: the piece that would hit your pawn has not come out yet', lead: 63 },
  holdResource: { factKind: 'not-yet', kind: 'computed', why: 'a pin or check kept in hand until their knight develops into it', lead: 65 },
  captureChoice: { factKind: 'capture-choice', kind: 'computed', why: 'which pawn capture — the other one hands their knight a square for good', lead: 71 },
  kickMap: { factKind: 'kick', kind: 'computed', why: 'the capture dragged their piece onto a square a pawn kicks it from, and where it can land', lead: 67 },
  breakRace: { factKind: 'point', kind: 'computed', why: 'both sides wanted one square for a pawn and yours got there first', lead: 66 },
  patternFails: { factKind: 'refuted', kind: 'computed', why: 'a stock shot that looks right and fails on this board, played out', lead: 72 },
  // MEMORY (David 2026-10-15): the student left theory from THIS position in
  // another game at a cost (`lastTimeHere`, off the book-departure rows). A
  // different move this time is the green direction; the same move again is the
  // hole repeating. Rare and earned, so both ride. Its kind (`last-here`)
  // rides beside the name, as it always has (whether it is said at all is
  // David's call, OUTLINE 2026-10-28) — never one of the move's reasons.
  lastTimeHere: { factKind: BOARD_COMPUTERS.lastTimeHere.kind, kind: 'computed', why: 'what the student played here in another game, what it cost, and that this time went another way', lead: 69, always: true },
  sameAsLastTime: { factKind: BOARD_COMPUTERS.lastTimeHere.kind, kind: 'computed', why: 'the same costly move the student played here in another game', lead: 78, always: true },
  tactic: { factKind: 'tactic', kind: 'tactic', why: 'a tactic the detectors proved for the student', lead: 90, always: true },
  threat: { factKind: 'threat', kind: 'threat', why: 'danger to the student on this board', lead: 95, always: true },
  // DANGER LEVELS (David 2026-10-18): a threat answered with a bigger one —
  // why their piece was left, and the line that punishes taking it. It covers
  // the threat it names, so it leads it.
  // THE CONCEPT A MOVE JUST PLAYED, either side (David 2026-10-18) — quiet on
  // a concept the student has proven (conceptRecord).
  playedConcept: { factKind: 'concept', kind: 'computed', why: 'the concept the move just played — a fork, a pin, a discovered attack — named for either side', lead: 78 },
  dangerLevels: { factKind: 'must-defend', kind: 'threat', why: 'a threat answered with a bigger one: the piece left, the bigger piece hit, and the line that punishes taking it', lead: 96, always: true },
  commentary: { factKind: 'concept', kind: 'computed', why: 'the computed board read (playCommentary)', lead: 30 },
  behavior: { factKind: 'student-leans', kind: 'observation', why: 'a Danya behaviour, rate-matched to his corpus', lead: 25 },
  // The opening's plan counted off master games (P2 #0): the break each side
  // actually goes for, with its share. Computed, never authored.
  openingIdea: { factKind: STORY_KIND['key-break'], kind: 'computed', why: 'the key break master games go for, as an idea while it still needs preparing (`openingStory`), and the opening summary', lead: 61 },
  // THE OPENING'S STORY (OS-3, `openingStory` through the board registry): on a
  // calm opening move these are the teaching — every fact teaches (role), so
  // none is an aside, and the turn's holds (a verdict, danger, a trade in
  // progress) keep them for a calm move.
  openingCost: { factKind: STORY_KIND['structure-cost'], kind: 'computed', why: "the hole the student's own pawn move left, and their piece that can reach it", lead: 63 },
  openingChoice: { factKind: STORY_KIND['branch-choice'], kind: 'computed', why: 'the branch the student chose against the main road, or the move that pays their structure its price', lead: 62 },
  openingTheirs: { factKind: STORY_KIND['their-setup'], kind: 'computed', why: 'the system their move chose and its master-game plan, or the hole their move gave away', lead: 60 },
  openingStory: { factKind: STORY_KIND.character, kind: 'computed', why: "the coming game's character once the kings are placed, or the board's plan once master games run out", lead: 59 },
  openingRoads: { factKind: STORY_KIND.fork, kind: 'computed', why: 'the real crossroads in front of the student, by family name, from master games', lead: 58 },
  // What the opening IS (the identity computer): what it provokes, the
  // structure its master main line reaches, a lasting gambit, sharpness, OTB
  // master games. Said once per game, right after the name.
  // Rides with the name (walk 2026-09-30, game 1: held all game because it
  // shares no square with the move being discussed).
  openingIdentity: { factKind: STORY_KIND.identity, kind: 'computed', why: 'what the named opening provokes, aims for and costs — computed from the master database (`openingStory`)', lead: 44, always: true },
  positional: { factKind: 'structure', kind: 'observation', why: 'the positional read', lead: 25 },
  opening: { factKind: 'opening', kind: 'opening', why: 'the opening named once, when it settles', lead: 45, always: true },
  structure: { factKind: 'structure', kind: 'computed', why: 'the named pawn structure and its plan', lead: 40 },
  pieceQuality: { factKind: 'worst', kind: 'computed', why: 'their best piece / your worst piece', lead: 35 },
  register: { factKind: 'deliberation', kind: 'computed', why: 'but-turn / hedge / candidate compare, where the move is earned', lead: 64 },
  gap: { factKind: 'their-cost', kind: 'computed', why: 'what the opponent’s move left undone', lead: 60 },
  positionFacts: { factKind: 'concept', kind: 'computed', why: 'position facts, already through coachDecider', lead: 50 },
  priorityFirst: { factKind: BOARD_COMPUTERS.priorityFirst.kind, kind: 'computed', why: 'the priority before the move', lead: 68 },
  // PROPHYLAXIS (census rank 2): the quiet move that stops their pin or kick before it lands.
  prophylaxis: { factKind: BOARD_COMPUTERS.prophylaxis.kind, kind: 'computed', why: 'the quiet move that stops their next pin or kick before it lands', lead: 66 },
  // THEIR CHAIN AND ITS BASE, one move before the lever (`chainLever`, David
  // 2026-12-06, his Nimzowitsch French: b3 and a4 hit the chain, "take the base").
  chainLever: { factKind: BOARD_COMPUTERS.chainLever.kind, kind: 'computed', why: 'their pawn chain, its base, and the pawns of yours that reach it — one move before the lever', lead: 64 },
  openCentre: { factKind: BOARD_COMPUTERS.openCentre.kind, kind: 'computed', why: 'their pawn offers to open the centre and the student is the better developed — the side that wants it open', lead: 66 },
  closedCentreKick: { factKind: BOARD_COMPUTERS.closedCentreKick.kind, kind: 'computed', why: 'their pawn kicks a piece, and with the centre locked a lost move costs little', lead: 63 },
  kingDefender: { factKind: BOARD_COMPUTERS.kingDefender.kind, kind: 'computed', why: 'their king stepped in to guard a pawn — a king is a poor defender', lead: 67 },
  rejectedTempting: { factKind: 'refuted', kind: 'computed', why: 'the tempting move and its refutation', lead: 66 },
  // The book move the student left, named with the job it does on the board
  // and what their move left undone (bookMoveWhy) — the "but" of their move.
  // RIDES WITH ITS DEPARTURE (Learn audit 2026-10-14, game 1: a threat turn
  // held the reason and "You left the book with …" spoke bare). It is offered
  // only on the departure ply, where the `opening` line (always) names it.
  knownSlip: { factKind: BOARD_COMPUTERS.slipsOnLine.kind, kind: 'computed', why: 'a known mistake or trap either side just played, with its punishment', lead: 66, always: true },
  moveGains: { factKind: BOARD_COMPUTERS.moveGains.kind, kind: 'computed', why: 'what the move stops, the order it keeps, the line it cuts', lead: 50, always: true },
  openingTheory: { factKind: BOARD_COMPUTERS.openingTheory.kind, kind: 'computed', why: "opening theory, calculated from the masters' games: the main move or a sideline, the other main tries and their aims, the reply, the score", lead: 40, always: true },
  bookMove: { factKind: BOARD_COMPUTERS.bookMove.kind, kind: 'computed', why: 'the student left the book: the order, the square or the line, and why it matters', lead: 64, always: true },
  // Behind the walkability check (2026-09-29): walk 2 heard 3 false lines in 4
  // — routes read off one engine line the CURRENT board cannot walk. Learn
  // filters aims through planArc.aimWalkableNow, and a student plan the
  // student never heard is never "let go".
  // Always rides (2026-09-30): it spoke 0 times in 252 walked plies, held
  // behind every stronger lead, though the computer fired 41 times offline on
  // 20 of his games. Their plan advancing IS the why of their move.
  planArc: { factKind: 'plan-arc', kind: 'plan', why: 'the plan taking shape / advancing / landing / given up — read twice, walkable from this board', lead: 70, always: true },
  // THE VERDICT ON THE STUDENT'S OWN MOVE always rides (Learn walk
  // 2026-10-01, game 1: …Rf6 threw −0.2 → −2.9 and the turn spoke only the
  // back-rank warning — the grade shared no square with it, so it was held).
  // backwardLook returns ONE of these two per move, so this adds one sentence.
  drawback: { factKind: 'quality', kind: 'drawback', why: 'what the student’s own move handed over', lead: 83, always: true },
  mistake: { factKind: 'move', kind: 'mistake', why: 'the mistake call-out', lead: 85, always: true },
  coachMistake: { factKind: 'their-cost', kind: 'coachMistake', why: 'the coach owning its own inaccuracy', lead: 84 },
  fundamental: { factKind: 'fundamental', kind: 'drawback', why: 'the fundamental the move broke', lead: 82 },
  movePoint: { factKind: 'point', kind: 'computed', why: 'the point of the student’s clean move', lead: 62 },
  // The verdict on a GOOD move at a decision moment (P2 #2): the student found
  // one of the only moves that held, and why the others failed.
  foundMove: { factKind: 'quality', kind: 'computed', why: 'the student found one of the only moves that held — and why the rest failed', lead: 79 },
  // THE ANSWER TO A HELD QUESTION (David 2026-10-02): at a deciding moment the
  // move was held back; once the student has played, it is revealed with its
  // reason. Always rides — a question posed and never answered is a tease.
  heldMove: { factKind: 'held', kind: 'computed', why: 'the move held back at a deciding moment, revealed after the student answered', lead: 80, always: true },
  slipAnswer: { factKind: 'held', kind: 'computed', why: 'the answer to the opponent\'s slip, revealed after the student moved from the board the coach said to look at', lead: 80, always: true },
  // What a quiet move is FOR — the reply it took away or the move it made
  // possible, both engine-proven (moveIntent). His most frequent point on a
  // clean move, and the one a board description never says.
  moveIntent: { factKind: 'point', kind: 'computed', why: 'what the student’s move prevents or prepares, engine-proven', lead: 75 },
  // "X first — Y straight away would have run into R" (census #1, his most
  // frequent missing point). Engine-proven by playing the follow-up first.
  // What THEIR move cost them (census #5): a hole your knight can use, their
  // own bishop shut in, castling given up, lasting structural damage.
  // Which piece takes back, and why (census #8): the file it opens, the
  // doubled pawn it avoids, the queen that would be hit with tempo.
  // Bringing pieces to their king (census #2): a shelter pawn taken, a
  // defender removed, a piece brought over or heading there next.
  kingAttack: { factKind: 'point', kind: 'computed', why: 'how the student’s move adds to the attack on their king', lead: 76 },
  // A rule broken for a reason (census #10): the same piece twice, a pawn in
  // front of your own king, the queen out early — the engine agrees, and the
  // board says why here.
  // Don't panic (census #7): their threat was real, the engine's move ignored
  // it, and the student played that move — "you didn't have to react".
  // Push for a win or hold (census #14): what a pawn up or down is worth in
  // THIS ending, while the engine keeps it better-not-won / worse-not-lost.
  pushOrHold: { factKind: 'push-or-hold', kind: 'computed', why: 'whether the ending is worth pressing or holding, by its type', lead: 60 },
  // The answer to the threat the instant wave just named (census T4): question
  // first, then what the engine's move does about it. Always rides — a threat
  // said without its answer is the describing he never does.
  threatAnswer: { factKind: 'must-defend', kind: 'computed', why: 'what to do about the threat just named — take, step out, kick, block, guard, or it can wait', lead: 81, always: true },
  falseAlarm: { factKind: 'false-alarm', kind: 'computed', why: 'a threat the student rightly ignored, and what answers it', lead: 72 },
  ruleException: { factKind: 'rule-exception', kind: 'computed', why: 'a beginner’s rule the move breaks, and why it is right here', lead: 73 },
  recapture: { factKind: 'trade', kind: 'computed', why: 'which piece takes back and why — compared with the other recapture', lead: 66 },
  theirMoveCost: { factKind: 'their-cost', kind: 'computed', why: 'what the opponent’s move cost them that the student can use', lead: 74 },
  moveOrder: { factKind: BOARD_COMPUTERS.enablingMove.kind, kind: 'computed', why: 'why the move had to come first — the follow-up played first loses material', lead: 77 },
  // ALWAYS rides: a switch is said once, the move it happens — held behind a
  // threat it is lost for good (Fried Liver walk 2026-09-29: the turn to sharp
  // came WITH the threat, lost the lead to it, and was never heard).
  character: { factKind: 'verdict', kind: 'computed', why: 'what the position is about just changed — tactical, positional, converting or holding', lead: 73, always: true },
  // THEIR MOVE'S PURPOSE (hand walk 2026-09-30, Ruy …g6: "g6 has a point: it
  // stops the mate with Qxh7" was HELD behind "Qd3 takes aim at the center" —
  // both rode `positionFacts` and offer order picked). The scoreboard's
  // "their move's purpose" is one of his biggest teaching kinds (4% landed);
  // it is what just happened, so it outranks every description.
  theirPurpose: { factKind: 'opponent-intent', kind: 'computed', why: "what the opponent's move was FOR — the threat of yours it stopped", lead: 74 },
  // What their QUIET move prepares (P2 #5), engine-proven from their seat.
  theirIntent: { factKind: 'opponent-intent', kind: 'computed', why: "what the opponent's quiet move prepares — engine-proven from their seat", lead: 73 },
  // TEMPO, COUNTED (P2 #7): their piece's third move while the student develops.
  // The contested open file, taken by the student's rook (planRace, live).
  fileRace: { factKind: 'point', kind: 'computed', why: 'you both wanted the open file and your rook took it first', lead: 64 },
  tempo: { factKind: 'opp-dev', kind: 'computed', why: 'their piece keeps moving in the opening while you develop — free moves, counted', lead: 70 },
  // A STRONG PLAYER'S CHOICE (P3, depersonalized): what a strong player plays here.
  strongChoice: { factKind: 'quality', kind: 'computed', why: 'what a strong player chooses in this exact position, from real games', lead: 57 },
  // THE SAFETY HABITS (P3 method beats): close the beat after the grade.
  blunderCheck: { factKind: 'method', kind: 'computed', why: 'the move left a piece they simply took — the habit that catches it', lead: 61 },
  // The mistake's habit closes the turn it belongs to (WO-ONE-COACH-01).
  mistakeHabit: { factKind: 'your-habit', kind: 'computed', why: 'the habit that finds this mistake next game — said after the loss', lead: 61 },
  autopilot: { factKind: 'your-habit', kind: 'computed', why: 'the popular move here cost — the moment to stop and check', lead: 59 },
  keepPressing: { factKind: 'method', kind: 'computed', why: 'winning, and a slow move gave them time — keep forcing', lead: 58 },
  pawnEnding: { factKind: 'method', kind: 'computed', why: 'the last pieces came off — count the pawn ending; the outside passer is a decoy', lead: 62 },
  // QUESTION THE KNEE-JERK (P3 method beat): closes the beat after the grade.
  kneeJerk: { factKind: 'your-habit', kind: 'computed', why: 'the reflex recapture cost — ask what comes first', lead: 60 },
  // WAS THE TRADE A GOOD DEAL (P3, T3 #45).
  trade: { factKind: 'trade', kind: 'computed', why: 'the trade you just made — good or bad deal, and why', lead: 68 },
  // THREE WAYS TO MEET CHECK (P3 method beat): once per game, before the student moves.
  checkMethod: { factKind: 'deliberation', kind: 'computed', why: 'you are in check and the king move is not the best answer — list all three', lead: 78 },
  // THE TIMING (P3, parity with review): the move is right NOW because of what came first.
  // The timing of the student's own move ("it works now because their
  // bishop has left") — a reason for the move, not "not yet, first this".
  timing: { factKind: 'point', kind: 'computed', why: 'why this move works now and did not a move earlier', lead: 69 },
  // STALEMATE WATCH (P2 #9): the one move that throws away a won game.
  // Count before you take (P3 how-to-calculate): the student's move lost the count.
  // Split the position (P3 method beat): opposite-side castling, two races.
  countMethod: { factKind: BOARD_COMPUTERS.countMethod.kind, kind: 'computed', why: 'the move took or stood on a square their pieces outnumber — count before you go', lead: 77 },
  stalemate: { factKind: 'deliberation', kind: 'computed', why: 'you are winning and one of your moves would stalemate them', lead: 81 },
  phase: { factKind: 'status', kind: 'computed', why: 'the game has changed phase — take stock of what the position is about now', lead: 72 },
  kingSafety: { factKind: 'king', kind: 'observation', why: 'your own king is still in the centre and castling is ready', lead: 55 },
  // THE STRUCTURE JUDGEMENTS (batch 6, `structureReads`): the second weakness,
  // the key pawn, the semi-outpost, the right piece, the route that fails, the
  // fighting line — a plan-layer reason, proven by its squares or its line.
  // Below what a move is FOR, above the board descriptions.
  structureJudgement: { factKind: 'judgement', kind: 'computed', why: 'a structural judgement — the weakness to aim at, the square, the piece, the route or the plan — proven on the board', lead: 54 },
  causalChain: { factKind: 'does', kind: 'tactic', why: 'a cross-move cause proven on the board — the earlier move that left the piece loose', lead: 80 },
};

/** WHAT A LEARN PRODUCER KNOWS ABOUT ITS FACT, before the one maker makes it
 *  the one fact (`learnFact`, WO-STORY-MATRIX-01 P1-6e). */
export interface LearnFactParts {
  lane: LearnLane;
  /** Whose move or plan the fact is about, when its producer knows (the shared
   *  lesson set carries it): placed in that side's step. Absent: read from the
   *  lane, the student's seat. */
  seat?: 'student' | 'opponent';
  /** THE COMPUTER THAT MADE IT — REQUIRED: a catalog row (`COMPUTER_CATALOG`),
   *  so every Learn fact says which computer it came from, like every other
   *  surface's. A producer that already holds the one fact hands its own. */
  computer: ComputerName;
  text: string;
  fen: string;
  squares?: readonly string[];
  /** The lines the sentence says — see `VoiceFact.lines`. */
  lines?: readonly SpokenLine[];
  /** The claims this line makes, so a claim already said is dropped (the
   *  claim ledger, `voicePackage`). */
  claims?: readonly string[];
  /** What rides on it (`factStakes`) — the door orders by this first. */
  stakes?: Stakes | null;
  /** TEACH OR DESCRIBE, from the ONE role table (`FACT_ROLE`) over the fact's
   *  own kind, when the producer knows it. A lane can carry both — the
   *  position-facts lane carries rules ("a king left in the middle gets caught
   *  the moment the center opens") beside plain descriptions — so the fact's
   *  role decides, and the lane is only the fallback (David 2026-10-13: "the
   *  deciding computer needs to value why statements over others"). */
  role?: FacetRole;
  /** The producing computer's own kind for this fact (a position-facts clause
   *  kind: deliberation, your-habit, …). The lane says which producer; this
   *  says which of its facts — emitted on the row, and for the lanes that
   *  carry many kinds it places the fact in the thought (`thoughtStepOf`). */
  factKind?: string;
  /** THIS FACT IS A REASON FOR THE STUDENT'S OWN LAST MOVE, from a lane that
   *  also carries other kinds (a position-facts rule: "Your Qa5 saves it from
   *  their knight"). Set by the producer, never read off the words; the door
   *  places it in the thought's "yours" step, where the move keeps one reason. */
  ownMoveReason?: boolean;
  /** The skill this fact teaches (a MisconceptionTagId), when the producer
   *  knows it — the fade reads it before the lane's own tag, so a lane that
   *  teaches many skills (the rules, the fundamentals) fades per skill. */
  skill?: string;
  /** ITS PROOF, OR WHY IT NEEDS NONE — REQUIRED (root cause, David
   *  2026-10-07): a producer that cannot answer this cannot speak. */
  proof: FactProof;
  /** The plan thread the line states, when it states one (the phase report's
   *  structure plan) — the fact is on that thread, and the game's story
   *  records the statement when the door keeps the line. */
  statesThread?: ThreadLine;
  /** IT NAMES A MOVE THE STUDENT HAS YET TO FIND — REQUIRED (OS-10): held
   *  while one is legal for the student (LEARN NAMES NO MOVE UNASKED). The
   *  producer answers it where the fact is made (`namesPlayableStudentMove`
   *  over the moves it names), never the door. */
  namesStudentMove: boolean;
  /** THE SAME IDEA WITHOUT THE MOVE (`CoachFact.heldForm`): what the door
   *  says in place of a fact that names the student's move. A pointer at the
   *  next decision (`points`) speaks only by the student's record — see
   *  `pointerSpeaks`. Absent: the fact waits in silence. */
  heldForm?: HeldForm;
}

/** A LEARN FACT AT THE DOOR — the one fact shape (`coachFact`) with the lane
 *  it rides (WO-STORY-MATRIX-01 P1-5). Every record the door weighs rides on
 *  the fact, so what the voice package kept is known by its id, never by its
 *  words — the role a producer gave among them (`CoachFact.role`, else the
 *  lane's lead decides). The producer's own kind, said on the row, stays
 *  beside it until its producers emit `CoachFact` (P1-6e). */
export type LaneFact = CoachFact & {
  lane: LearnLane;
  factKind?: string;
  /** The plan thread a line states, written to the game's story when the
   *  door keeps it (`StoryStore.commitKeptThreads` — the phase report's
   *  structure plan). */
  statesThread?: ThreadLine;
};

/** The kind a Learn fact is placed by: its producer's own kind on the lanes
 *  that carry many (`positionFacts`, `phase`, the behaviours — each said under
 *  the teaching move it makes, `danyaBehaviors.BehaviorKind`), else its
 *  lane's — the one group table places both (`FACT_GROUP`, WO-STORY-MATRIX-01
 *  P1-4). */
function laneKind(lane: LearnLane, factKind: string | undefined): CoachFactKind {
  // The plan lane carries the plan thread's own kind where it has one (the
  // worst piece's road, round 5), like the behaviour lane carries its own.
  return (lane === 'positionFacts' || lane === 'phase' || lane === 'behavior' || lane === 'planArc' || lane === 'thought') && factKind && isCoachFactKind(factKind) ? factKind : LEARN_LANES[lane].factKind;
}

/** THE ONE MAKER OF A LEARN FACT (WO-STORY-MATRIX-01 P1-6e), called where
 *  the fact is made. Its `id` is the producer's name for it, unique among the
 *  facts handed to one door call: the door finds what it kept by it
 *  (`VoiceFact.factId`), and the page finds the kept line's marks by it. It is
 *  placed by its lane — Learn's speaking slot — from the student's seat
 *  (`thoughtStepOf`), or in the student's own step when its producer marks it
 *  as the reason for their move (`ownMoveReason`); its seat is the side that
 *  step is about: theirs in their step, the student's otherwise. */
export function learnFact(id: string, f: LearnFactParts): LaneFact {
  const kind = laneKind(f.lane, f.factKind);
  const step: ThoughtStep = f.ownMoveReason ? 'yours' : f.seat ? stepOf(kind, f.seat) : thoughtStepOf(f.lane, f.factKind);
  const seat = f.seat ?? (step === 'theirs' ? 'opponent' : 'student');
  return {
    id, kind, group: placeFact(kind, seat).group, step, computer: f.computer, text: f.text, fen: f.fen,
    squares: f.squares ?? [], claims: f.claims ?? [], stakes: stakesOf(kind, f.stakes), proof: f.proof, seat,
    namesStudentMove: f.namesStudentMove, thread: f.statesThread?.key ?? LOCAL_THREAD,
    ...(f.lines ? { lines: f.lines } : {}), ...(f.skill ? { skill: f.skill } : {}),
    lane: f.lane,
    ...(f.role ? { role: f.role } : {}),
    ...(f.factKind ? { factKind: f.factKind } : {}),
    ...(f.statesThread ? { statesThread: f.statesThread } : {}),
    ...(f.heldForm ? { heldForm: f.heldForm } : {}),
  };
}

/** DANGER speaks first, whatever else is on the board (David 2026-10-05:
 *  "threat first"): an insight before "your knight is attacked" is backwards. */
export const DANGER_LANES: ReadonlySet<LearnLane> = new Set<LearnLane>(['threat', 'dangerLevels', 'threatAnswer']);

/** The lead of one wave of a turn, handed to the next wave. `mateTurn` says a
 *  forced mate spoke in it: the turn stays on the mate across BOTH waves (the
 *  replay of 2026-10-19, 48.d6: "There's a forced mate here — mate in 2" in
 *  the instant wave, then a passed-pawn plan lecture in the late one). */
/** A price this high (centipawns) may carry a verdict, so the instant line
 *  waits for it (`instantWaitsForVerdict`, `nextBoardGate`). Whether the turn
 *  IS a verdict turn is the voiced slip (`LearnTurnTag.slipCp`), not this bar. */
export const VERDICT_TURN_CP = 100;

export interface TurnLead {
  lane: LearnLane; squares: readonly string[]; mateTurn?: true;
  /** What the lead was worth when it spoke (its stakes, or its learned lead):
   *  a later wave of the turn leads only by outranking it on the same scale. */
  value?: number;
  /** The squares of the idea for the move to come that this turn's waves have
   *  said (the core thread, WO-THINK-01) — a later wave's idea must be its
   *  support or news in its own right. Absent when none was said. */
  thread?: readonly string[];
}

export interface TurnDecision {
  pkg: VoicePackage;
  /** Lanes offered this turn, in the order they were offered. */
  offered: LearnLane[];
  /** Lanes whose fact reached the voice. */
  spoke: LearnLane[];
  /** The lane that led, or null when nothing spoke (WO-1b). */
  lead: TurnLead | null;
  /** Board-true facts the lead pick kept quiet — not a cap: a lower-ranked
   *  claim that shares nothing with the lead is a second thought, and one
   *  thought per turn is the rule. Recorded so the audit can see what the
   *  ranking cost. */
  held: LearnLane[];
  /** A pointer at the student's next decision spoke this turn: the move it
   *  points at counts as prompted (a hinted find is not proof). */
  pointed?: boolean;
  /** Lanes that spoke their SHORT phrasing because the student's own record
   *  proves the skill (David 2026-09-30: "Short phrasing when green"). */
  faded: LearnLane[];
  /** THE PROOF LEDGER — the same contract as `CoachDecision` (one coach P1,
   *  2026-10-07): the proof of every fact that SPOKE, keyed by the fact's
   *  id (never its words), and the lanes that spoke a conclusion on the `stated` escape. */
  proofOf: ReadonlyMap<string, Proof>;
  unproven: number;
  unprovenLanes: LearnLane[];
}

/** THE FADE. A lane that teaches a skill the student has PROVEN (green on the
 *  heat map — `capabilityProven`) says only its first sentence: the point, not
 *  the lesson again. Not a cap (G4.5): the student's own record decides, and
 *  grey or red keeps the full teaching. A lane fades when it records the
 *  answer itself or is said before the move (its skill proven elsewhere); a
 *  line about a slip just made never fades. */
/** GRADUAL and per skill — the one rule in `fadeText` (every surface). */
export type { FadeLevels } from './fadeText';
/** A POINTER AT THE NEXT DECISION speaks only while its skill is red or grey
 *  in the student's record — no fade level at all (David 2026-11-05: "keep the
 *  point at moves without stating them for beginners but not … for players
 *  that don't need it"). Amber (75–89%) or green (90%+): the student finds it
 *  alone; that is the practice. */
export function pointerSpeaks(points: string, green: FadeLevels | null): boolean {
  return fadeLevelOf(green, points) === null;
}

export function fadeWhenGreen(lane: LearnLane, text: string, green: FadeLevels | null, skill: string | undefined, kind: string | null): string {
  if (!green || green.size === 0) return text;
  const role = COMPUTER_ROLES[lane];
  // A fact's own skill (recorded through the same tag table) fades it; else
  // the lane's tag, when the lane records answers itself OR is said before the
  // move (David 2026-10-18: threat-spotting green, the threat warning still
  // spoke in full — a pre-move warning records no answer, so the green proven
  // elsewhere never reached it). A line about a slip just made never fades.
  const before = !!role && saidBeforeTheMove(role);
  const fades = !!role?.tag && (role.held.state === 'wired' || before);
  const tag = skill ?? (fades ? role.tag : null);
  // The one shortener (`recordShortening`): the skill or the lane's tag,
  // else the teaching layer the fact's kind belongs to.
  const level = shortenLevel(green, tag, kind);
  // A WARNING BEFORE THE MOVE is never silenced by the fade: the threat voice
  // already decided which threats a green student hears (`THREAT_VOICE`: a
  // hidden one keeps one short line), so the fade cuts it to that line at most.
  return fadeText(text, before && level === 'silent' ? 'short' : level);
}

/** Lanes that always ride for a beginner: the principle, said every time. */
const BEGINNER_ALWAYS: ReadonlySet<LearnLane> = new Set<LearnLane>(['fundamental', 'ruleException']);

/** The boards a Learn turn may talk about (`decideTurn`'s `boards`). */
export interface TurnBoards { now: string; studentMove: string | null }

/** About a move already played: the student's move (its verdict, its cost, the
 *  tactic it played) or their reply to it (what it was for, what it cost them,
 *  the time it lost). Said from the board between the two moves. */
const ABOUT_A_PLAYED_MOVE: ReadonlySet<LearnLane> = new Set<LearnLane>([
  'mistake', 'drawback', 'fundamental', 'blunderCheck', 'mistakeHabit', 'kneeJerk', 'autopilot', 'countMethod',
  'checkMethod', 'foundMove', 'playedConcept', 'knownSlip', 'heldMove', 'slipAnswer', 'keepPressing',
  'theirPurpose', 'theirIntent', 'theirMoveCost', 'gap', 'coachMistake', 'tempo', 'opening', 'openingIdentity',
]);

function onSpeakableBoard(f: LaneFact, boards: TurnBoards): boolean {
  const on = (fen: string | null): boolean => !!fen && (samePosition(f.fen, fen) || (!!f.altFen && samePosition(f.altFen, fen)));
  if (on(boards.now)) return true;
  return on(boards.studentMove) && ABOUT_A_PLAYED_MOVE.has(f.lane);
}

/** The door. Every Learn free-play utterance is assembled here. */
/** THEIR MOVE'S VERDICT AND COST — what it threw away or handed over. Like the
 *  'but' of the student's own move, these are not the reason for the move; one
 *  of them speaks beside the one reason. */
const THEIR_MOVE_VERDICT: ReadonlySet<LearnLane> = new Set<LearnLane>(['coachMistake', 'theirMoveCost', 'gap', 'tempo']);
/** A reason for the student's own move: what it did, never its verdict. */
function ownMoveReasonStep(lane: LearnLane, step: ThoughtStep): boolean { return step === 'yours' && DNA_BEAT[lane] !== 'but'; }
/** A reason for their move: what it was for, never its verdict or cost. */
function theirMoveReasonStep(lane: LearnLane, step: ThoughtStep): boolean { return step === 'theirs' && !THEIR_MOVE_VERDICT.has(lane); }

export function decideTurn(
  /** Each lane's fact, made by its producer (`learnFact`). */
  facts: readonly LaneFact[],
  /** What this turn has already said out loud (see `buildVoicePackage`). */
  alreadySaid?: string,
  /** Every phrase already spoken this game. */
  priorKeys?: ReadonlySet<string>,
  /** The lead an EARLIER wave of this same turn already spoke. This wave may
   *  only lead if it outranks it; otherwise it speaks support and safety only,
   *  so a turn stays one thought across its two waves. */
  priorLead?: TurnLead | null,
  /** The tags the student's record has PROVEN (`loadProvenTags`) — lanes on
   *  them fade to their short phrasing. Null when the record is not loaded. */
  green?: FadeLevels | null,
  /** The beginner register (`beginnerRegister`, from the record): the fundamental behind a slip and the
   *  beginner's rule a move breaks ride every turn instead of competing for
   *  the lead (David 2026-10-02: "Explain fundamentals"). Register only — the
   *  other lanes decide exactly as for anyone else. */
  beginner = false,
  /** Which turn this wave belongs to — emitted on the row so an audit can
   *  join a student move's waves. */
  turn: LearnTurnTag | null = null,
  /** THE TURN'S HOLDS — claims an earlier wave of THIS turn kept quiet, for
   *  any reason. A later wave may not speak them (7.O-O replay 2026-10-20: the
   *  late wave held the Bg4 idea as an aside and the phase wave said it). The
   *  door reads it and writes what it holds; the caller starts a fresh set
   *  for each turn, so a held claim is free again once the turn moves on. */
  heldThisTurn: Set<string> | null = null,
  /** Who owns the voice of this turn (`VoiceOwner`). */
  owner: VoiceOwner = 'open',
  /** The student's own chance on the board they move on next (`ChanceHold`). */
  chance: ChanceHold | null = null,
  /** THE BOARDS THIS TURN MAY TALK ABOUT (David 2026-12-06, his Scandinavian:
   *  "their counterplay is …d5" said with …d5 on the board, "…e6 hitting your
   *  pawn on d5" after their queen took it). `now`: the board on screen;
   *  `studentMove`: the board after the student's move, before their reply.
   *  Null: the caller has no live board (a test of the door's mechanics). */
  boards: TurnBoards | null = null,
): TurnDecision {
  const decideStart = Date.now();
  if (owner === 'mission') return ownedTurn(facts, turn, decideStart);
  const chanceSquares = new Set(chance?.squares ?? []);
  /** A fact that points at a chance the student has yet to answer, before
   *  they have moved — their own (a piece to win, a shot, a mate) or one
   *  against them (a piece to save, their fork, their mate threat): it shares
   *  the chance's squares, or it is that mate. EXPLAIN AT THE MISS (David
   *  2026-11-05, WO-LEARN-SWING-01 P1): a danger waits like anything else —
   *  said before the move it is the answer handed over; said once the miss
   *  stands it is the lesson. */
  const pointsAtChance = (f: LaneFact): boolean => {
    if (!chance) return false;
    const m = isStaked(f.stakes) ? f.stakes.mate : undefined;
    if (chance.mate && m?.for === 'you' && m.forced) return true;
    if (chance.theirMate && m?.for === 'them') return true;
    return f.squares.some((q) => chanceSquares.has(q) && sameOccupant(q, [f.fen, ...(f.altFen ? [f.altFen] : [])], chance.fen));
  };
  const offered: LearnLane[] = [];
  const faded: LearnLane[] = [];
  const open: Array<VoiceFact & { factId: string; lane: LearnLane; offerValue: number; offerRank: number }> = [];
  const phaseHeld: LearnLane[] = [];
  const moveHeld: LearnLane[] = [];
  const chanceHeld: LearnLane[] = [];
  const heldEarlier: LearnLane[] = [];
  const voiceHeld: LearnLane[] = [];
  const staleHeld: LearnLane[] = [];
  // ONE COMPUTER, ONE VOICE A TURN (the say-once Learn's page used to filter
  // by hand, `saidComputers`): a fact from the shared set (`thought`) whose
  // computer one of Learn's own lanes offers in this wave is the same read
  // twice — the lane's fact speaks, the shared one is held, and the row says so.
  const laneSaid: LearnLane[] = [];
  const laneComputers = new Set(facts.filter((f) => f.lane !== 'thought').map((f) => f.computer as string));
  // POINTERS (WO-LEARN-SWING-01): a fact that names the student's next move
  // speaks its held form in its place. A pointer at the decision speaks by the
  // record (`pointerSpeaks`) and once a game — its `pointer:<skill>` claim rides
  // the say-once ledger, so the skill's other moments stay unprompted and the
  // record keeps measuring it.
  const pointersHeld: string[] = [];
  // The fact as it was VOICED, by id — the owner's drawer reports what the
  // student heard (the pointer and its claim), never the move it held back.
  const voicedAs = new Map<string, LaneFact>();
  const asHeld = (named: LaneFact): LaneFact => {
    const h = named.heldForm;
    if (!named.namesStudentMove || !h?.text.trim()) return named;
    if (h.points && !pointerSpeaks(h.points, green ?? null)) { if (!pointersHeld.includes(h.points)) pointersHeld.push(h.points); return named; }
    // The same fact, said in its held form: it keeps its id (the page finds
    // the kept line's arrows by it) and its lane.
    return {
      ...named, id: named.id, text: h.text, squares: [...h.squares], proof: h.proof, namesStudentMove: false,
      claims: h.points ? [...named.claims, `pointer:${h.points}`] : named.claims,
      ...(h.lines ? { lines: h.lines } : {}),
    };
  };
  for (const named of facts) {
    const f = asHeld(named);
    if (f !== named) voicedAs.set(named.id, f);
    if (!f.text.trim()) continue;
    offered.push(f.lane);
    if (f.lane === 'thought' && laneComputers.has(f.computer as string)) { if (!laneSaid.includes(f.lane)) laneSaid.push(f.lane); continue; }
    // A FACT ABOUT A BOARD THAT IS GONE IS NEVER SAID (2026-12-06). A fact on
    // the board after the student's move speaks only when it is about a move
    // already played — the student's move or their reply to it; a forecast
    // read there ("their counterplay is …d5") was answered by the reply.
    if (boards && !onSpeakableBoard(f, boards)) { if (!staleHeld.includes(f.lane)) staleHeld.push(f.lane); continue; }
    // THE LANE MAY FILL A LEARN SLOT AT ALL (`turnSlots.LEARN_LANE_RULE`, the
    // persona's slot rules); the rest is held as not-in-slot (fix A).
    if (!laneMaySpeak(f)) { if (!voiceHeld.includes(f.lane)) voiceHeld.push(f.lane); continue; }
    if (factOutOfPhase(f)) { if (!phaseHeld.includes(f.lane)) phaseHeld.push(f.lane); for (const c of f.claims) heldThisTurn?.add(c); continue; }
    if (heldThisTurn && f.claims.some((c) => heldThisTurn.has(c))) { if (!heldEarlier.includes(f.lane)) heldEarlier.push(f.lane); continue; }
    // LEARN NAMES NO MOVE UNASKED (OS-10): a fact that names a move the
    // student can play next waits — the producer said which (REQUIRED).
    if (f.namesStudentMove) { if (!moveHeld.includes(f.lane)) moveHeld.push(f.lane); for (const c of f.claims) heldThisTurn?.add(c); continue; }
    if (pointsAtChance(f)) { if (!chanceHeld.includes(f.lane)) chanceHeld.push(f.lane); for (const c of f.claims) heldThisTurn?.add(c); continue; }
    const text = fadeWhenGreen(f.lane, f.text, green ?? null, f.skill, f.kind ?? null);
    if (text !== f.text && !faded.includes(f.lane)) faded.push(f.lane);
    // Green is silent: the fade said nothing.
    if (!text.trim()) continue;
    // ONE REASON PER MOVE, ACROSS EVERY WAVE AND BOTH SEATS (Learn tapes
    // 2026-10-19 and 2026-10-29: "That's what strong players play here — it
    // saves it…" then "Your queen to a5 saves it…"; "Their d4 frees their
    // bishop…" then "Their d4 stakes a claim in the center…"). Every reason for
    // a move — whichever computer gave it — carries the one claim for that
    // move, so the say-once ledger keeps one: the most valuable in this wave
    // (the package keeps the first of a claim, and the facts go in by value),
    // and in a later wave the reason an earlier one already said.
    // A producer that knows its fact is the reason for the student's own move
    // said so (`ownMoveReason`, placed in the fact's step at the door); the
    // lane is only the fallback.
    const moveClaim = turn && turn.kind !== 'phase'
      ? (ownMoveReasonStep(f.lane, f.step) ? `own-move-reason:${turn.ply}` : theirMoveReasonStep(f.lane, f.step) ? `their-move-reason:${turn.ply}` : null)
      : null;
    const claims = moveClaim ? [...f.claims, moveClaim] : f.claims;
    // A story beat speaks whole or not at all (prod audit 2026-10-20). The
    // fact's id rides into the package, so what it keeps is known by its id.
    // The fade cuts the marks its words took with them (`cutMarksWithWords`).
    const marks = text === f.text ? { squares: f.squares, lines: f.lines } : cutMarksWithWords(f.text, text, { squares: f.squares, lines: f.lines }, f.fen, null);
    open.push({ factId: f.id, lane: f.lane, kind: LEARN_LANES[f.lane].kind, text, fen: f.fen, squares: marks.squares, claims, lines: marks.lines, proof: f.proof, whole: STORY_LANES.has(f.lane),
      offerValue: stakeValue(f.stakes) ?? leadOf(f),
      offerRank: (OWED_ANSWER.has(f.lane) ? 1 : 0) - (fallbackReason(f.claims) ? 1 : 0) });
  }
  // THE FACTS GO IN BY VALUE, so where two claim one thing the package keeps
  // the one worth more — never the one a producer happened to offer first. An
  // answer the coach owes goes first; a move's fallback reason (its board job)
  // last — it is said only when no sharper computer had one.
  const byOffer = open.map((o, i) => ({ o, i })).sort((a, b) => b.o.offerRank - a.o.offerRank || b.o.offerValue - a.o.offerValue || a.i - b.i).map((x) => x.o);
  const verified = buildVoicePackage(byOffer.map(({ factId, kind, text, fen, squares, claims, lines, whole }) => ({ factId, kind, text, fen, squares, claims, lines, whole })), alreadySaid, priorKeys);
  // THE FACT EACH SURVIVOR CAME FROM, BY ITS ID (WO-STORY-MATRIX-01 P1-5).
  // The package may trim a sentence, and two facts may share words; this
  // used to find the lane by the first fact whose words CONTAINED the kept
  // text, so "your knight on f3 attacks the pawn on e5" was filed under the
  // fact that said "Mark it: your knight on f3 attacks the pawn on e5" — its
  // lane, its step, its stakes and its proof. Every record below is read off
  // the fact itself (`src`).
  const factById = new Map(facts.map((f) => [f.id, f] as const));
  const sourceOf = (k: VoiceFact): LaneFact | undefined => (k.factId === undefined ? undefined : factById.get(k.factId));
  type Survivor = { fact: VoiceFact; lane: LearnLane; src: LaneFact };
  const survivors: Survivor[] = verified.kept.flatMap((k) => { const src = sourceOf(k); return src ? [{ fact: k, lane: src.lane, src }] : []; });
  const refusedWhy: Partial<Record<LearnLane, string>> = {};
  for (const d of verified.dropped) { const l = sourceOf(d.fact)?.lane; if (l && !survivors.some((x) => x.lane === l)) refusedWhy[l] ??= d.reason; }

  // ONE ORDER, NO HOLD (David 2026-10-05: "If there are 5 important facts or a
  // plan that comes from the move then the user needs to hear it"). The door
  // no longer picks one thought and holds the rest: every survivor of the
  // package speaks. What decides the SEQUENCE is computed, not a lane table:
  //   1. danger first (the threat, and what to do about it);
  //   2. then the fact with the most at stake (`factStakes.stakeValue`);
  //   3. then the rest in his turn grammar (the DNA beat), stakes first
  //      inside a beat, the lane table only as the tie-break for facts that
  //      carry no stakes.
  const stakeOf = (x: Survivor): number => stakeValue(x.src.stakes) ?? 0;
  /** THE NEWS FIRST (David 2026-12-06, measured on his gold notes): a fact on
   *  the squares of their reply — the move just played on the board on screen
   *  — leads its peers. How many of the move's squares it touches. */
  const replySquares = boards?.studentMove ? squaresChanged(boards.studentMove, boards.now) : null;
  const onMove = (f: VoiceFact): number => {
    if (!replySquares || replySquares.size === 0) return 0;
    let n = 0;
    for (const q of new Set(f.squares ?? [])) if (replySquares.has(q)) n += 1;
    return n;
  };
  /** A fact that TEACHES — its role says so, or (no role) its lane is not a
   *  board description. A teaching fact is a reason, never "an aside". */
  const teaches = (x: Survivor): boolean => {
    const r = x.src.role;
    if (r) return r === 'teach';
    return !(LEARN_LANES[x.lane].lead <= DESCRIPTION_LEAD || x.lane === 'positionFacts');
  };
  const value = (x: Survivor): number => stakeOf(x) || leadOf(x.src);
  /** Which step of the thought a surviving fact says — its own. */
  const stepOf = (x: Survivor): ThoughtStep => x.src.step;
  /** A reason for the student's own move that teaches (never its verdict). */
  const ownReasonOf = (x: Survivor): boolean => ownMoveReasonStep(x.lane, stepOf(x)) && teaches(x);
  // ONE CLAIM, ONE SEAT (unity U6, Learn walk #26: the d5 pawn was "a
  // discovered attack in waiting" for them AND "pinned by your rook" — one
  // geometry read from both sides). Facts about the same squares collapse to
  // the one that matters: danger first, then the bigger stake. Squares are
  // the facts' own, coupled at emission — never read back out of the prose.
  const subsumed = new Set<Survivor>();
  for (const a of survivors) {
    if (subsumed.has(a)) continue;
    for (const b of survivors) {
      if (a === b || subsumed.has(b)) continue;
      // ONE SAME-CLAIM RULE with Review (`factSelector.sameClaim`): the fact's
      // KIND is its family — the loose piece on e2 is not the pin through e2
      // (B12). A pin and the discovery behind it are both a tactic, and still
      // collapse.
      if (!sameClaim({ sq: a.fact.squares ?? [], family: claimFamily(a.src.kind) }, { sq: b.fact.squares ?? [], family: claimFamily(b.src.kind) }, 'geometry')) continue;
      const ad = DANGER_LANES.has(a.lane); const bd = DANGER_LANES.has(b.lane);
      // A MOVE'S VERDICT IS ITS OWN CLAIM: its cost ("it left e5 short of a
      // defender") shares squares with what the move does ("it attacks e5")
      // and is not the same claim. One geometry read from two seats (a pin
      // and the discovery behind it) still collapses; danger still subsumes.
      if (!ad && !bd && (DNA_BEAT[a.lane] === 'but') !== (DNA_BEAT[b.lane] === 'but')) continue;
      // THE STUDENT'S OWN MOVE KEEPS ITS REASON (V6, Learn on David's record
      // 2026-10-20: "the point of your move" lost to a board read of the same
      // squares, and the move got no reason). One claim, said once — as what
      // the move did, unless the other seat is danger.
      const ao = !ad && ownReasonOf(a);
      const bo = !bd && ownReasonOf(b);
      const loser = ad !== bd ? (ad ? b : a) : ao !== bo ? (ao ? b : a) : value(b) > value(a) ? a : b;
      subsumed.add(loser);
      if (loser === a) break;
    }
  }
  // YOUR FORCED MATE COMES FIRST (2026-10-13). Danger leads a turn — unless
  // the student has a forced mate on the board: they mate before any threat
  // of theirs lands, so "they threaten Qxf2" beside "you have mate in three"
  // teaches the wrong priority. The seat and the forcing come from the stake
  // (`mateStakes`), never from the prose.
  const ownForcedMate = survivors.some((x) => {
    if (subsumed.has(x)) return false;
    const m = (isStaked(x.src.stakes) ? x.src.stakes.mate : undefined);
    return m?.for === 'you' && m.forced;
  });
  const dangerWaits = (x: { lane: LearnLane }): boolean => ownForcedMate && DANGER_LANES.has(x.lane);
  // A MATE TURN STAYS ON THE MATE (hard-question walk 2026-10-11, 21.e6: the
  // allowed mate in 6 was said between a weak-pawn lecture and "the scare is
  // empty"). A fact staked at a forced mate makes every fact that is neither
  // danger nor itself a mate wait for a calm board.
  // A forced mate, whoever's and however far — read off the stake's own flag.
  const isMateFact = (x: Survivor): boolean => !!(isStaked(x.src.stakes) ? x.src.stakes.mate : undefined)?.forced;
  const mateTurn = !!priorLead?.mateTurn || survivors.some((x) => !subsumed.has(x) && isMateFact(x));
  const verdict = survivors.find((x) => x.lane === 'mistake' && !subsumed.has(x)) ?? null;
  // A DANGER THAT COSTS SOMETHING NOW (OS-1 replay 2026-10-19, 22.Rxa5: "No
  // rush yet — if you play b4 and they answer Ra1, their rook pins your
  // bishop" spoke for twenty seconds and the blunder's verdict, queued behind
  // it, was never heard). A warning with nothing lost by force this move is
  // not danger on a verdict turn: it waits. A danger with stakes always
  // speaks — the stakes are the producer's own (`threatStakes`), never prose.
  // Read by the thought's own step, so a board clause that is danger
  // (`must-defend`) is held by the same rule as a danger lane.
  const presentDanger = (x: Survivor): boolean =>
    (DANGER_LANES.has(x.lane) || stepOf(x) === 'danger') && stakeOf(x) > 0;
  /** A slip the turn SAYS makes this whole turn a verdict turn, weighed by
   *  its own price — the one grade, never a raw-cp bar beside it. */
  const slipCp = turn ? turn.slipCp : null;
  const costTurnValue = slipCp !== null ? stakeValue(costStakes(slipCp)) ?? null : null;
  // THE TURN'S HOLDS DECIDE BEFORE ITS LEAD (Learn audit 2026-10-14, LD2: a
  // lead was picked, then held by the mate rule, and the row named a lead that
  // never spoke). One predicate, read by the lead pick and the speak loop.
  const midExchange = turn ? turn.midExchange : null;
  const moment = learnMoment(turn, facts);
  // THE WHY UNIT OWNS THE DECISION'S WHY ONLY WHEN IT WAS BUILT (a unit that
  // recorded a reason says nothing, so the door's own why speaks).
  // THE LADDER OWNS THE CORRECTION'S SLOTS ONLY WHEN IT WAS NOT RULED OUT (a
  // ladder that came back empty says nothing, so the door's own lanes speak).
  // `ownerBuilt` is the one flag `ownedSlots` reads for the moment's producer.
  const ownerBuilt = moment === 'correction' ? turn?.ladder !== 'none' : turn?.whyUnit === 'built';
  const priceUnsettled = !!turn && !turn.priceSettled;
  // ONE ANSWER PER HELD FACT: why it waits (the hold and its reason used to be
  // two computations, and a costly-move hold was reported as 'mate-turn').
  const baseHold = (x: Survivor): HoldReason | null => {
    if (LEARN_MOMENT_LOCK && moment !== null && !speaksOnMoment(x.src, moment, ownerBuilt)) return moment === 'quiet' ? 'quiet-turn' : ownedHold(x.src, moment, ownerBuilt) ?? 'not-in-slot';
    // AN AFFIRM NEVER SPEAKS ON AN UNSETTLED PRICE: it can wait a turn; a
    // move praised at depth 14 and a mistake at 16 is the coach lying twice.
    if (priceUnsettled && DNA_BEAT[x.lane] === 'affirm') return 'price-unsettled';
    if (mateTurn && !DANGER_LANES.has(x.lane) && !isMateFact(x)) return 'mate-turn';
    // A VERDICT TURN STAYS ON THE VERDICT (David 2026-10-11, the "very good"
    // bar: 35–50 words, one lead). When the student's move is graded, the
    // grade, its cost ('but' beats) and any danger speak; a plan, a route or a
    // method aside worth less than the verdict waits for a calm move.
    if (verdict && x !== verdict && !presentDanger(x) && !VERDICT_TURN_STEPS.has(stepOf(x))
      && stakeOf(x) < stakeOf(verdict)) return 'verdict-turn';
    // …AND A COSTLY MOVE IS A VERDICT TURN IN EVERY WAVE, whichever lane
    // carries the grade: the move's own cost is the verdict's weight.
    if (!verdict && costTurnValue !== null && !presentDanger(x) && !VERDICT_TURN_STEPS.has(stepOf(x))
      && stakeOf(x) < costTurnValue) return 'verdict-turn';
    // A TRADE IN PROGRESS IS A NOW TURN (Learn walk 2026-10-19, 12…Nxb3 and
    // 13…Bxg3: "break open with the pawn push that is ready now" and
    // "overprotect your best piece" while the recapture was owed). An idea, a
    // plan or a board read waits until the trade is finished; danger, the
    // verdict and a tactic still speak.
    if (midExchange && (DNA_BEAT[x.lane] === 'point' || STORY_LANES.has(x.lane)) && x.lane !== 'tactic' && !isMateFact(x)) return 'mid-exchange';
    return null;
  };
  // THE SLOTS (fix A + B): on a Learn moment each fact fills one slot of the
  // turn's shape or is held as not-in-slot; one fact a slot, the one worth most
  // by its own stakes among those no other rule holds.
  const slotWinner = new Map<LearnSlot, Survivor>();
  const slotOfX = (x: Survivor): LearnSlot | null => (moment !== null ? learnSlotOf(x.src, moment, ownerBuilt) : null);
  if (LEARN_MOMENT_LOCK && moment !== null) {
    for (const x of survivors) {
      const sl = slotOfX(x);
      if (!sl || baseHold(x)) continue;
      const w = slotWinner.get(sl);
      // The habit slot: the mistake's own habit holds any other habit lane,
      // whatever its value (one habit, the one this mistake needs).
      const firstOf = (y: Survivor): number => (sl === 'habit' && y.lane === 'mistakeHabit' ? 1 : 0);
      if (!w || firstOf(x) > firstOf(w) || (firstOf(x) === firstOf(w) && stakeOf(x) > stakeOf(w))) slotWinner.set(sl, x);
    }
  }
  const holdWhy = (x: Survivor): HoldReason | null => {
    const base = baseHold(x);
    if (base || !LEARN_MOMENT_LOCK || moment === null) return base;
    const sl = slotOfX(x);
    if (!sl || slotWinner.get(sl) !== x) return 'not-in-slot';
    return null;
  };
  const turnHolds = (x: Survivor): boolean => holdWhy(x) !== null;
  // THE LEAD IS PICKED IN THE THREAD'S OWN ORDER: danger, then stakes, then —
  // between two unstaked facts — one that teaches over one that describes,
  // then the more valuable (2026-11-05). With his measured rates an unstaked
  // description can carry the highest value ("your bishop on f1 can come out
  // to c4", 76): it led by value, became the anchor every other description is
  // checked against, was then held as a second thought itself, and took the
  // real lead's support down with it.
  let top: Survivor | null = null;
  for (const x of survivors) {
    if (subsumed.has(x) || dangerWaits(x) || turnHolds(x)) continue;
    if (!top) { top = x; continue; }
    const xd = DANGER_LANES.has(x.lane); const td = DANGER_LANES.has(top.lane);
    if (xd !== td) { if (xd) top = x; continue; }
    if (stakeOf(x) === 0 && stakeOf(top) === 0) {
      const xt = teaches(x); const tt = teaches(top);
      if (xt !== tt) { if (xt) top = x; continue; }
    }
    if (value(x) > value(top)) top = x;
  }
  // ONE REASON FOR ONE MOVE (Learn audit 2026-10-18, 121 words: "The queen
  // bears down on c5, d5, e5 and f5…" AND "Your queen to a5 saves it from
  // their knight on c3"): every reason for the move carries the move's one
  // claim, so the package kept one (by value; the board-teacher's fallback
  // last). EVERY STUDENT MOVE GETS ITS OWN REASON (David 2026-10-14): that one
  // is never an aside — on a good move it was held whenever a plan or a board
  // read led the turn, so the coach explained danger and never what a good
  // move was for.
  const live = (x: Survivor): boolean => !subsumed.has(x) && !dangerWaits(x) && !turnHolds(x);
  // IMPORTANT IS COMPUTED, NOT COUNTED (David 2026-10-06: "if there are 5
  // important facts … the user needs to hear it"): at least a pawn at stake
  // (`factStakes`, discounted by distance), a forced mate, or a beginner's
  // principle speaks in its step whatever else the step holds.
  const important = (x: Survivor): boolean =>
    stakeOf(x) >= PAWN_AT_STAKE || isMateFact(x) || (beginner && BEGINNER_ALWAYS.has(x.lane));
  // ONE FACT PER STEP (WO-THINK-01): each move keeps one reason, the student's
  // move one cost and their move one verdict, the position one verdict, the
  // turn one habit — the most valuable (an answer the coach owes first, a
  // move's fallback reason last). A further cost, verdict or habit speaks when
  // it carries real stakes or must ride ("every reason for a slip speaks" —
  // each carries the slip's price); a second reason for one move never does.
  // The move claims above keep the reason one across waves.
  type Slot = 'yours-reason' | 'yours-cost' | 'their-reason' | 'their-verdict' | 'verdict' | 'habit';
  const slotOf = (x: Survivor): Slot | null => {
    const st = stepOf(x);
    if (st === 'verdict' || st === 'habit') return st;
    if (st === 'yours') return DNA_BEAT[x.lane] === 'but' ? 'yours-cost' : 'yours-reason';
    if (st === 'theirs') return THEIR_MOVE_VERDICT.has(x.lane) ? 'their-verdict' : 'their-reason';
    return null;
  };
  // The turn is about the slip, so its own habit is the turn's one habit —
  // as it was when the habit rode inside the verdict (WO-ONE-COACH-01).
  // THE MOVE'S MOST IMPORTANT JOB, BY ITS STAKES (CLAUDE.md rule 3, by
  // surface — Learn: one reason a move, the most important by its computed
  // stakes; the lane's learned value only breaks a tie). An owed answer still
  // comes first and a fallback reason last.
  const slotRank = (x: Survivor): number => {
    const slot = slotOf(x);
    const byStakes = slot === 'yours-reason' || slot === 'their-reason' ? stakeOf(x) * 1e3 : 0;
    return (OWED_ANSWER.has(x.lane) || x.lane === 'mistakeHabit' ? 1e9 : 0) - (fallbackReason(x.fact.claims) ? 1e9 : 0) + byStakes + value(x);
  };
  const slotPick = new Map<Slot, Survivor>();
  for (const x of survivors) {
    const slot = slotOf(x);
    if (!slot || !live(x)) continue;
    const best = slotPick.get(slot);
    if (!best || slotRank(x) > slotRank(best)) slotPick.set(slot, x);
  }
  // The move's one reason (when it teaches) — never an aside, it rides.
  const ownReason = ((): Survivor | null => { const p = slotPick.get('yours-reason'); return p && ownReasonOf(p) ? p : null; })();
  // ONE THREAD FOR THE MOVE TO COME (WO-THINK-01, David 2026-10-29: "One
  // thread, never a stack"; prod Learn 2026-10-29 said "don't cash in on g4
  // yet", "nothing attacks f7 yet", "a pawn break is ready now" and "their
  // knight sits in front of c2" in one turn). The choices, the not-yet and the
  // board carry ONE idea: the most valuable leads it, and another speaks only
  // as its support — it shares a square, one per step — or as news in its own
  // right (important). An earlier wave's idea anchors this wave's.
  const isCore = (x: Survivor): boolean => CORE_STEPS.has(stepOf(x));
  // A reason leads the thread over a description; then the more valuable.
  const coreLive = survivors.filter((x) => live(x) && isCore(x)).sort((a, b) => Number(teaches(b)) - Number(teaches(a)) || onMove(b.fact) - onMove(a.fact) || value(b) - value(a));
  const priorThread = priorLead?.thread ?? null;
  const touches = (x: { fact: VoiceFact }, sq: readonly string[]): boolean => (x.fact.squares ?? []).some((q) => sq.includes(q));
  const thread = priorThread ? coreLive.find((x) => touches(x, priorThread)) ?? null : coreLive[0] ?? null;
  const threadSquares = thread ? (thread.fact.squares ?? []) : (priorThread ?? []);
  const coreKeep = new Set<Survivor>();
  // RELEVANCE, NOT A COUNT (David 2026-11-20, G4.5): a core fact speaks when
  // it is the thread, is news in its own right, or is LINKED to the thread —
  // it works on a square the thread names. "One per step" was a count; an
  // unlinked idea is another thread and stays unspoken.
  if (thread) coreKeep.add(thread);
  for (const x of coreLive) {
    if (x === thread) continue;
    if (important(x)) { coreKeep.add(x); continue; }
    if (touches(x, threadSquares)) coreKeep.add(x);
  }
  /** Why the thought holds this fact, or null when it speaks. */
  const thoughtHold = (x: Survivor): HoldReason | null => {
    if (isCore(x)) return coreKeep.has(x) ? null : 'second-thought';
    const slot = slotOf(x);
    if (!slot || slotPick.get(slot) === x) return null;
    // A move has ONE reason whatever rides on the others (Learn tape
    // 2026-10-29: two reasons for their d4 in one turn); a second cost,
    // verdict or habit with real stakes, or one that must ride, is news.
    if (slot === 'yours-reason' || slot === 'their-reason') return 'same-step';
    return important(x) || LEARN_LANES[x.lane].always === true ? null : 'same-step';
  };
  const priorValue = priorLead ? priorLead.value ?? LEARN_LANES[priorLead.lane].lead : -1;
  const ownLead = top && (!priorLead || DANGER_LANES.has(top.lane) || value(top) > priorValue) ? top : null;
  const anchor = ownLead ? (ownLead.fact.squares ?? []) : (priorLead?.squares ?? []);
  const keep: VoiceFact[] = [];
  const spoke: LearnLane[] = [];
  const held: LearnLane[] = [];
  // WHY each lane was held — the door's decision made inspectable (A-plan P0:
  // "count before you take" was held 4 of 4 and nothing said why).
  const heldWhy: Partial<Record<LearnLane, HoldReason>> = {};
  const hold = (lane: LearnLane, why: HoldReason): void => { if (!held.includes(lane)) held.push(lane); heldWhy[lane] ??= why; };
  for (const l of phaseHeld) hold(l, 'out-of-phase');
  for (const l of moveHeld) hold(l, 'names-move');
  for (const l of chanceHeld) hold(l, 'names-chance');
  for (const l of heldEarlier) hold(l, 'held-this-turn');
  for (const l of laneSaid) hold(l, 'lane-said');
  for (const l of voiceHeld) hold(l, 'not-in-slot');
  for (const l of staleHeld) hold(l, 'stale-board');
  // "NOTHING HINGES ON YOUR NEXT MOVE" NEVER SITS BESIDE A STAKE (Alekhine
  // walk 2026-10-19: "Watch c2 — a knight forks there in 2…" then "Nothing
  // hinges on your next move"). Both were true — every top move met the fork —
  // but the calm read only speaks on a turn where nothing else is at stake.
  const calmRead = (x: { fact: VoiceFact }): boolean => !!x.fact.claims?.includes('srr:any-move-fine');
  const somethingAtStake = survivors.some((y) => !calmRead(y) && !subsumed.has(y) && stakeOf(y) > 0);
  for (const x of survivors) {
    { const why = holdWhy(x); if (why) { hold(x.lane, why); continue; } }
    if (dangerWaits(x)) { hold(x.lane, 'danger-waits'); continue; }
    if (somethingAtStake && calmRead(x)) { hold(x.lane, 'contradicts'); continue; }
    // A DESCRIPTION — nothing at stake, from a lane that describes the board
    // (or an unstaked board-read riding position facts) — speaks only as
    // SUPPORT: it must touch the lead's squares AND add one of its own. "Your
    // queen on d3 takes aim at the center" beside "g6 stops the mate" is the
    // board described where he explains the move (hand walks 2026-09-30).
    // Everything staked or teaching speaks, however many there are.
    const describes = x !== ownLead && stakeOf(x) === 0 && !(beginner && BEGINNER_ALWAYS.has(x.lane))
      && !teaches(x);
    const sq = x.fact.squares ?? [];
    const restates = describes && !(sq.some((q) => anchor.includes(q)) && sq.some((q) => !anchor.includes(q)));
    // A DANGER TURN STAYS ON THE DANGER (prod tape 2026-10-06: a hanging queen
    // and, in the same breath, a slow-plan test and "leave the capture hanging
    // over them" — 171 words). While a threat leads, another fact speaks if it
    // touches the danger's squares, is bigger news by stake, or must ride;
    // the rest waits for a calm board. Relevance, not a count.
    const offTopic = !!ownLead && DANGER_LANES.has(ownLead.lane) && x !== ownLead && x !== ownReason && !DANGER_LANES.has(x.lane)
      // A must-ride lane still rides — unless it is a board IDEA (the point
      // beat: their plan, the structure), which keeps until the board calms.
      && (LEARN_LANES[x.lane].always !== true || DNA_BEAT[x.lane] === 'point') && !(beginner && BEGINNER_ALWAYS.has(x.lane))
      // "Bigger news BY STAKE": what is at stake decides, never a fact's lead
      // (an unstaked plan's learned lead must not outrank a hanging queen).
      && !sq.some((q) => anchor.includes(q)) && (stakeOf(x) === 0 || stakeOf(x) < stakeOf(ownLead));
    // THE THOUGHT (WO-THINK-01): one fact per step, one thread for the move to
    // come — replacing "a reason is important too", under which every fact a
    // producer marked as teaching spoke, so a turn stacked five reasons about
    // five different things (prod Learn 2026-10-29, 102 words a move). A reason
    // is still valued over a description: it leads its step.
    const thought = thoughtHold(x);
    if (subsumed.has(x)) { hold(x.lane, 'subsumed'); continue; }
    // THE MOVE'S JOB IS REQUIRED (rule 3): the reason a move keeps — the
    // student's and theirs — is never held as a restatement or off the
    // danger's topic; a turn whose move job was computed says it.
    const moveJob = x === slotPick.get('yours-reason') || x === slotPick.get('their-reason');
    if (moveJob && !thought) {
      keep.push(x.fact);
      if (!spoke.includes(x.lane)) spoke.push(x.lane);
      continue;
    }
    if (!restates && !offTopic && !thought) {
      keep.push(x.fact);
      if (!spoke.includes(x.lane)) spoke.push(x.lane);
    } else hold(x.lane, restates ? 'restates' : offTopic ? 'off-topic' : thought ?? 'second-thought');
  }
  // ONE HABIT A TURN (prod Learn audit 2026-10-20: a 142-word mistake turn
  // taught "End every move with a count…" AND "Blunder check… run CCT… That is
  // the 'Is my move safe?' habit"). A fact carrying a `method:` claim teaches a
  // habit; the turn keeps one — the habit the verdict itself carries (the turn
  // is about that slip), else the most valuable — and holds the rest. A habit
  // already said in an earlier wave of the turn holds this wave's, unless it
  // rides inside the verdict.
  const METHOD_SAID = 'turn:method-said';
  const teachesMethod = (f: VoiceFact): boolean => !!f.claims?.some((c) => c.startsWith('method:'));
  const methodKept = survivors.filter((x) => keep.includes(x.fact) && teachesMethod(x.fact));
  if (methodKept.length > 0) {
    const saidBefore = !!heldThisTurn?.has(METHOD_SAID);
    // The verdict's own habit: inside the verdict, or its own fact in the
    // habit step (`mistakeHabit`, said last — WO-ONE-COACH-01).
    const verdictHabit = methodKept.find((x) => x === verdict) ?? methodKept.find((x) => x.lane === 'mistakeHabit');
    const winner = saidBefore ? (verdictHabit ?? null)
      : (verdictHabit ?? [...methodKept].sort((a, b) => value(b) - value(a))[0]);
    for (const x of methodKept) {
      if (x === winner) continue;
      keep.splice(keep.indexOf(x.fact), 1);
      if (!keep.some((f) => sourceOf(f)?.lane === x.lane)) { const i = spoke.indexOf(x.lane); if (i >= 0) spoke.splice(i, 1); }
      hold(x.lane, 'one-method');
    }
    if (winner) heldThisTurn?.add(METHOD_SAID);
  }
  // THE MARGINAL BAR — LENGTH IS DECIDED BY VALUE, NEVER BY A COUNT (David
  // 2026-10-19: "Too many words should be controlled by the algo!!", after a
  // real-record walk averaged 158 words a move). Every fact above cleared the
  // relevance tests, and every "important" one spoke however much the turn had
  // already said. Up to the 80-word average nothing changes. Past it, a further
  // fact must carry real stakes (a pawn or more, `factStakes`) or be a reason
  // the student's move fell short; an unstaked lesson or description waits for
  // a calm move. The lead, danger, the move's own reason, a mate and a
  // beginner's principle always ride. No word cap (2026-10-15): a staked fact
  // still speaks however long the turn — the bar rises, it never stops.
  const wordsIn = (t: string): number => t.split(/\s+/).filter(Boolean).length;
  const rides = (x: Survivor): boolean => x === ownLead || x === ownReason
    || DANGER_LANES.has(x.lane) || DNA_BEAT[x.lane] === 'but' || isMateFact(x) || (beginner && BEGINNER_ALWAYS.has(x.lane));
  const kept = survivors.filter((x) => keep.includes(x.fact));
  let words = wordsIn(alreadySaid ?? '') + kept.filter(rides).reduce((n, x) => n + wordsIn(x.fact.text), 0);
  for (const x of kept.filter((k) => !rides(k)).sort((a, b) => value(b) - value(a))) {
    if (words >= TURN_WORD_TARGET && stakeOf(x) < PAWN_AT_STAKE) {
      keep.splice(keep.indexOf(x.fact), 1);
      if (!keep.some((f) => sourceOf(f)?.lane === x.lane)) { const i = spoke.indexOf(x.lane); if (i >= 0) spoke.splice(i, 1); }
      hold(x.lane, 'marginal');
      continue;
    }
    words += wordsIn(x.fact.text);
  }
  const laneFor = (f: VoiceFact): LearnLane | undefined => sourceOf(f)?.lane;
  const beatOf = (f: VoiceFact): number => {
    const lane = laneFor(f);
    return lane ? BEAT_ORDER[DNA_BEAT[lane]] : BEAT_ORDER.point;
  };
  // THE TURN IS SAID IN HIS ORDER (WO-THINK-01): danger first, then the name,
  // what your move changed, what theirs changed, the choices, "not yet", the
  // idea on the board, what the position is about, and the habit last — never
  // as an opener (Learn tape 2026-10-15: "Blunder check before you let go of a
  // piece…" spoke before "Castle queenside was a mistake"). Inside a step the
  // thread's own fact leads, then the DNA beat (a move's reason before its
  // cost), then the more valuable.
  const stepRank = (f: VoiceFact): number => {
    const x = survivors.find((y) => y.fact === f);
    if (!x) return THOUGHT_ORDER.board;
    return DANGER_LANES.has(x.lane) ? -1 : THOUGHT_ORDER[stepOf(x)];
  };
  const threadFirst = (f: VoiceFact): number => (thread && f === thread.fact ? 0 : 1);
  const worth = (f: VoiceFact): number => { const src = sourceOf(f); return src ? value({ fact: f, lane: src.lane, src }) : 0; };
  keep.sort((a, b) => stepRank(a) - stepRank(b) || threadFirst(a) - threadFirst(b) || beatOf(a) - beatOf(b) || onMove(b) - onMove(a) || worth(b) - worth(a));
  // What this wave held joins the turn's holds — the producer's own claims,
  // never the per-move reason marker (a held reason must not silence the
  // reason a later wave gives the same move).
  // A claim that SPOKE joins it too (found 2026-12-02 by unlocking the moment
  // gate: the late wave said the prophylaxis idea, nothing registered its
  // claim, and the phase wave of the same turn said it again). The ledger is
  // "one key across producers", so it cannot be only the held ones — a spoken
  // claim is the one a later wave must not repeat.
  if (heldThisTurn) {
    for (const x of survivors) {
      for (const c of x.fact.claims ?? []) if (!c.startsWith('own-move-reason:') && !c.startsWith('their-move-reason:')) heldThisTurn.add(c);
    }
  }
  // THE TURN'S MOMENT, NAMED (WO-COACH-NEXT-TO-YOU-01 C1). The thought keeps
  // its order (the heart: what their move changed, then ONE idea for the move
  // to come — the thread above), so the door already says one forward moment
  // a turn; what it lacked was saying WHICH, so the record can dial it (C2)
  // and an audit can count it. The moment is the danger's when one spoke (the
  // question before the student's move), else the thread's, else the first
  // forward fact said; and whether their move was read beside it.
  const keptSurvivors = keep.map((f) => survivors.find((x) => x.fact === f)).filter((x): x is Survivor => !!x);
  const partOf = (x: Survivor): TurnPart => turnPartOf(x.src.group, x.src.seat);
  const forward = (p: TurnPart): p is CoachMoment => isMoment(p) && p !== 'their-move';
  const momentSaid: CoachMoment | null = keptSurvivors.some((x) => DANGER_LANES.has(x.lane) || stepOf(x) === 'danger') ? 'question'
    : thread && keep.includes(thread.fact) && forward(partOf(thread)) ? partOf(thread) as CoachMoment
      : (keptSurvivors.map(partOf).find(forward) ?? null);
  const readTheirMove = keptSurvivors.some((x) => partOf(x) === 'their-move');
  const pkg: VoicePackage = {
    spoken: joinSpoken(keep),
    kept: keep,
    dropped: [
      ...verified.dropped,
      ...survivors.filter((x) => !keep.includes(x.fact)).map((x) => ({ fact: x.fact, reason: 'a description that adds nothing to the lead', said: false })),
    ],
  };
  // THE LEAD IS WHAT SPOKE (prod Learn audit 2026-10-29, ply 18): a lead held
  // after it was chosen — "one habit a turn" kept the verdict's habit over the
  // blunder check that led — hands the lead to the first fact that speaks, so
  // the next wave anchors on a sentence the student heard.
  const spokenLead = ownLead && keep.includes(ownLead.fact) ? ownLead
    : ownLead && keep[0] ? survivors.find((x) => x.fact === keep[0]) ?? null
      : null;
  // The turn's idea travels with its lead: this wave's thread if it spoke,
  // else the one an earlier wave said.
  const threadSaid = thread && keep.includes(thread.fact) ? (thread.fact.squares ?? []) : priorThread;
  const lead: TurnLead | null = spokenLead
    ? { lane: spokenLead.lane, squares: spokenLead.fact.squares ?? [], value: value(spokenLead), ...(mateTurn ? { mateTurn: true as const } : {}), ...(threadSaid ? { thread: threadSaid } : {}) }
    : null;
  // THE PROOF LEDGER over what spoke — the proof travels with the fact from
  // its producer (`LaneFact.proof`), never re-derived.
  // Keyed by the FACT, never its words (CLAUDE.md rule 3: the door decides
  // on data).
  const proofKey = (k: VoiceFact): string => k.factId ?? `${laneFor(k) ?? '-'}|${(k.claims ?? []).join(',')}`;
  const proofOf = new Map<string, Proof>();
  const unprovenLanes: LearnLane[] = [];
  for (const k of keep) {
    const src = sourceOf(k);
    if (!src) continue;
    if (isProof(src.proof)) proofOf.set(proofKey(k), src.proof);
    else if (src.proof.none === 'stated' && !unprovenLanes.includes(src.lane)) unprovenLanes.push(src.lane);
  }
  // THE WHY THAT WAS COMPUTED AND NOT SAID — measured, never decided here:
  // a proven fact whose words the door cut (faded) — read off the door's own
  // record, never off the sentence.
  const proofUnsaid: LearnLane[] = [];
  for (const k of keep) {
    const p = proofOf.get(proofKey(k)); const lane = laneFor(k);
    if (p && lane && p.short && faded.includes(lane) && !proofUnsaid.includes(lane)) proofUnsaid.push(lane);
  }
  const heldWithProof: LearnLane[] = [];
  const heldStaked: LearnLane[] = [];
  for (const x of survivors) {
    if (keep.includes(x.fact)) continue;
    if (isProof(x.src.proof) && !heldWithProof.includes(x.lane)) heldWithProof.push(x.lane);
    if (stakeOf(x) > 0 && !heldStaked.includes(x.lane)) heldStaked.push(x.lane);
  }
  // EMIT every decision (the algo-audit rule): a door whose decisions cannot be
  // inspected can only be judged by reading the tape.
  // Read off the thought's "yours" step — the facts about the student's own
  // move, whichever lane carried them (a position-facts rule, a binding) —
  // with the DNA beat saying a reason ('affirm') from a cost ('but').
  const ownKept = keep.map((f) => survivors.find((x) => x.fact === f)).filter((x): x is Survivor => !!x && stepOf(x) === 'yours');
  const ownMove = ownKept.some((x) => DNA_BEAT[x.lane] === 'but') ? 'but' : ownKept.length > 0 ? 'affirm' : null;
  // WHICH COMPUTER gave the move its reason — so an audit can tell an
  // engine-proven purpose from a board description (the why counter reads
  // wording; this reads the source).
  const ownLanes = [...new Set(ownKept.map((x) => x.lane))];
  // …and whether that reason carries a COMPUTED proof (a line, proven
  // squares) — the lane alone cannot say: `movePoint` carries both the
  // engine's winning line and a board description.
  const ownProven = ownKept.some((x) => proofOf.has(proofKey(x.fact)));
  // WHAT spoke inside a many-fact lane (A-plan P0: the weighing and the habit
  // ride the position-facts lane, so a lane count could not see them).
  const spokeKinds = keep.flatMap((f) => { const k = sourceOf(f)?.factKind; return k ? [k] : []; });
  const worthFrom: Record<string, 'learned' | 'lane' | 'stake'> = {};
  for (const f of facts) if (f.text.trim()) worthFrom[f.lane] ??= worthSource(f);
  const pointersSaid = [...new Set(keep.flatMap((f) => (f.claims ?? []).filter((c) => c.startsWith('pointer:')).map((c) => c.slice('pointer:'.length))))];
  const pointers = pointersSaid.length || pointersHeld.length ? { pointers: { said: pointersSaid, heldByRecord: [...pointersHeld] } } : {};
  const spokeAnyMoment = [...new Set(keptSurvivors.filter((x) => speaksAnyMoment(x.src)).map((x) => x.lane))];
  // FIX K — THE TURN'S SLOTS ON ITS ROW: each slot of the moment filled (by
  // which lane) or empty, and the words the turn spoke.
  const SLOTS_OF: Record<LearnMoment, readonly LearnSlot[]> = {
    correction: ['theirMove', 'allowed', 'danger', 'habit', 'turningPoint', 'frame'],
    decision: ['why', 'theirMove', 'turningPoint', 'frame'],
    quiet: ['turningPoint', 'frame'],
  };
  const slotsRow: Record<string, string> | undefined = moment && LEARN_MOMENT_LOCK ? Object.fromEntries(SLOTS_OF[moment].map((sl) => {
    const w = slotWinner.get(sl);
    if (ownedSlots(moment, ownerBuilt).has(sl)) return [sl, moment === 'correction' ? 'ladder' : 'why-unit'];
    return [sl, w && spoke.includes(w.lane) ? `filled:${w.lane}` : w ? `empty:held:${heldWhy[w.lane] ?? 'later'}` : 'empty:no-candidate'];
  })) : undefined;
  const wordsSpoken = pkg.spoken.split(/\s+/).filter(Boolean).length;
  if (offered.length > 0) emitLearnTurn({ ...(slotsRow ? { slots: slotsRow, words: wordsSpoken } : {}), ...pointers, spokeKinds, spokeAnyMoment, worthFrom, offered: [...offered], spoke: [...spoke], lead: lead?.lane ?? null, moment: momentSaid, readTheirMove, turnMoment: moment, whyUnit: turn?.whyUnit ?? null, held: [...held], faded: [...faded], unproven: unprovenLanes.length, unprovenLanes: [...unprovenLanes], proofUnsaid: [...proofUnsaid], heldWithProof: [...heldWithProof], heldStaked: [...heldStaked], heldWhy: { ...heldWhy }, refusedWhy: { ...refusedWhy }, ownMove, ownLanes, ownProven, turn, decidedAt: Date.now(), decideMs: Date.now() - decideStart });
  reportEverything(facts.map((x) => voicedAs.get(x.id) ?? x), turn, new Set(pkg.kept.flatMap((k) => (k.factId ? [k.factId] : []))), (f) =>
    pkg.dropped.find((d) => d.fact.factId === f.id)?.reason ?? heldWhy[f.lane] ?? refusedWhy[f.lane] ?? null);
  return { pkg, offered, spoke, lead, held, faded, proofOf, unproven: unprovenLanes.length, unprovenLanes, pointed: pointersSaid.length > 0 };
}

/** EVERYTHING THE TURN WEIGHED (the owner's drawer, `everythingEvents`): each
 *  offered fact, the computer that made it, and whether it spoke — and if not,
 *  the door's own reason. Builds nothing unless the drawer listens. */
function reportEverything(facts: readonly LaneFact[], turn: LearnTurnTag | null, keptIds: ReadonlySet<string>, why: (f: LaneFact) => string | null): void {
  if (!everythingListening()) return;
  const offered = facts.filter((f) => f.text.trim());
  emitEverything({
    surface: 'learn',
    door: 'learn-turn',
    at: offered[0] ? { fen: offered[0].fen, ply: turn?.ply ?? null } : null,
    lines: offered.map((f) => {
      const said = keptIds.has(f.id);
      return { computer: `${f.computer} (${f.lane})`, kind: f.kind, text: f.text, said, why: said ? null : (why(f) ?? 'not kept'), fen: f.fen, claims: [...f.claims] };
    }),
  });
}

/** A turn a mission owns: nothing speaks, every offered lane is held as
 *  `mission`, and the row is emitted like any other decision. */
function ownedTurn(facts: readonly LaneFact[], turn: LearnTurnTag | null, decideStart: number): TurnDecision {
  const offered = facts.filter((f) => f.text.trim()).map((f) => f.lane);
  const held = [...new Set(offered)];
  const heldWhy: Partial<Record<LearnLane, HoldReason>> = {};
  for (const l of held) heldWhy[l] = 'mission';
  if (offered.length > 0) emitLearnTurn({ spokeKinds: [], spokeAnyMoment: [], worthFrom: {}, offered: [...offered], spoke: [], lead: null, turnMoment: learnMoment(turn, facts), whyUnit: turn?.whyUnit ?? null, held: [...held], faded: [], unproven: 0, unprovenLanes: [], proofUnsaid: [], heldWithProof: [], heldStaked: [], heldWhy, refusedWhy: {}, ownMove: null, ownLanes: [], ownProven: false, turn, decidedAt: Date.now(), decideMs: Date.now() - decideStart });
  reportEverything(facts, turn, new Set(), (f) => heldWhy[f.lane] ?? null);
  return { pkg: { spoken: '', kept: [], dropped: [] }, offered, spoke: [], lead: null, held, faded: [], proofOf: new Map(), unproven: 0, unprovenLanes: [] };
}

/** The turn the student is in right now, as its waves have left it. */
export interface LiveTurn {
  /** The board the turn's waves read (the board after the coach's reply). */
  fen: string;
  ply: number;
  /** The slip this turn says (`LearnTurnTag.slipCp`). */
  slipCp: number | null;
  /** The move's price is settled (`MovePrice.settled`). */
  priceSettled: boolean;
  /** How the move's price was searched, once it has landed. */
  price: PriceSearch | null;
  midExchange: string | null;
  /** The move was right at a real decision (`LearnTurnTag.decision`). */
  decision: LearnDecision | null;
  /** The decision's why unit: built, or the reason it was not (`LearnTurnTag.whyUnit`). */
  whyUnit: WhyUnitState | null;
  /** The correction's ladder: built, none, or not known yet (`LearnTurnTag.ladder`). */
  ladder: LadderState | null;
  /** Everything the turn's earlier waves said out loud. */
  said: string;
  /** The turn's holds (`decideTurn`'s `turnHolds`). */
  holds: Set<string>;
}

/** THE PHASE REPORT IS ONE MORE WAVE OF THE TURN IT WAS READ ON (root cause 6,
 *  Smith-Morra replay 2026-10-19). It used to reach the voice one sentence at
 *  a time, each its own door call with no turn and nothing already said, so
 *  subsumption, the verdict hold and the word average never saw it — and six
 *  lines dripped out over 47 s, after 8.Bxf7+'s verdict, about the board
 *  before it. Now the whole report is decided ONCE, inside the turn: its cost,
 *  its trade, what it already said and the lead it spoke. A report whose turn
 *  is over (the student has moved on) is not a wave of the live turn, and
 *  returns null — its board is gone. */
export function decidePhaseWave(
  /** The report's facts, each made by the one maker (`learnFact`, lane
   *  `phase`) on the board it describes. */
  facts: readonly LaneFact[],
  readFen: string,
  live: LiveTurn | null,
  ctx: { priorKeys?: ReadonlySet<string>; priorLead?: TurnLead | null; green?: FadeLevels | null; beginner: boolean; owner: VoiceOwner; chance: ChanceHold | null },
): TurnDecision | null {
  if (!live || !samePosition(live.fen, readFen)) return null;
  return decideTurn(
    facts,
    live.said, ctx.priorKeys, ctx.priorLead ?? null, ctx.green ?? null, ctx.beginner,
    { kind: 'phase', ply: live.ply, slipCp: live.slipCp, priceSettled: live.priceSettled, price: live.price, midExchange: live.midExchange, decision: live.decision, whyUnit: live.whyUnit, ladder: live.ladder },
    live.holds,
    ctx.owner,
    ctx.chance,
  );
}

/** One line for the audit log: which lanes were offered and which spoke. */
export function describeTurnDecision(d: TurnDecision): string {
  return `lanes offered=[${d.offered.join(',')}] spoke=[${d.spoke.join(',')}] lead=${d.lead?.lane ?? '-'} held=[${d.held.join(',')}]`;
}
