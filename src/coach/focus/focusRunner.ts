/**
 * THE FOCUS RUNNER (WO-LEARN-FOCUS-01 → WO-FOCUS-TACTICS-01,
 * `docs/LEARN-FOCUS.md` §4, §9, §10) — a pure state machine.
 * `stepFocus(state, event)` returns the next state and the EFFECTS; the page
 * only carries them out (`useFocusRunner`). Every decision — when to ask,
 * when to teach a miss, when a chance is prompted, when the rung moves — is
 * made here, where a test can hold it.
 *
 * EVERY GAME IS THE TACTICS FOCUS, the same for everyone (David 2026-10-22:
 * "Should be the same as now but tactics added in"): the pre-game line. THE
 * QUESTION BEFORE THE MOVE FOLLOWS THE RECORD (WO-COACH-NEXT-TO-YOU-01 C2/C3,
 * David 2026-11-06: "We can unlock the silent narrations"): a chance whose
 * skill is red or grey on the student's record is asked — the target and the
 * habit, never the move — until it is found twice this game; amber is not
 * asked and gets the clue after a miss; green gets neither, and its miss is
 * explained by the door. A find is silent (it pays its coins and burst)
 * unless it answers a question said out loud. What the RUNG decides
 * (`RUNG_TIERS`):
 *   - rung 0: a miss holds the board — a clue, then Try again / Play on; a
 *     second miss offers Show me (the student's tap, never automatic) or Play
 *     on;
 *   - rung 1: the same, and a second miss plays on with no answer;
 *   - rungs 2–3: no pause and no clue — the coach punishes, and the recap
 *     shows it.
 * The answer is NEVER shown unasked. Every miss goes on the recap's list, with
 * Play it out from the board before it. The one exception outside the focus
 * is a deciding blunder, once a game, at rungs 0–1: "That one decides the
 * game. Want it back?"
 */
import { Chess, type Color } from 'chess.js';
import type { MisconceptionTagId } from '../../data/misconceptionTags';
import { levelOfTag, type MotifLevel } from '../../data/tacticMotifs';
import type { RewardKind } from '../../services/rewardEvents';
import { NO_RUN, stepRun, TEMPO_HAD_LINE, TEMPO_LET_OFF_LINE, TEMPO_RUN_MIN, type TempoRun } from './tempoRun';
import { positionKey } from '../../services/positionProvenance';
import {
  chancesAt, decidingBlunder, judgeChance, leftLoose, PLANTABLE, solvePlies, walkedInto,
  type ChanceDifficulty, type ChanceVerdict, type FocusChance, type FocusMove, type ReadLine,
} from './focusChances';
import { askLine, clueLine, creditLine, endLine, recapLabel, shownLine, spotLine } from './focusLines';
import { DECIDING_LINE, type FocusId, type FocusSeat } from './focusCard';
import type { FocusSetup } from './focusSetup';
import type { MissionPhase } from '../../missions/missionCard';
import { createPhaseTransitionState, detectPhaseTransition, type PhaseTransitionState } from '../../services/phaseTransitionDetector';
import { PHASES } from './focusRotation';
import { judgeOpeningMove, NO_OPENING_JUDGE, type OpeningJudgeState, type SkillVerdict } from './openingJudge';
import { judgeEndgameMove } from './endgameTechniqueJudge';
import { judgeKingAttackMove } from './kingAttackJudge';
import { attackPosed } from './attackPlant';
import type { HeatState } from '../../services/holdRate';
import { processCue } from './processCue';
import { momentDial, type MomentDial } from '../../services/coachMoment';
import { carryHeads, isMotifChance, NO_PLANTS, PLANT_SPACING_PLIES, plantAsk, presents, type FocusPlantAsk, type OwedPattern, type PlantState } from './focusPlant';
import { RUNG_TIERS, rungFrom, rungProgressLine, rungUpLine, type RungGame, type TacticsRung } from './focusRung';
import {
  CASTLE_LOSING_CP, CASTLE_REMINDER_LINE, castleRewindAsk, castleProbe, castleReady, castleStopLine, castleVerdict,
  isAttack, reminderDue, rewindTarget, type CastleBoard, type CastleProbe, type CastleSide, REWIND_MAX_MOVES, rewindMoves, castleLookAhead, castleWhatIf,
} from './castlingWatch';

export interface SeatTally { posed: number; found: number; missed: number; steered: number }

/** Who made the chance on this board: the coach's planted slip on your side,
 *  its flipped tactic on theirs, or nobody. */
export type PlantedSeat = FocusSeat | null;

interface BoardState {
  fen: string;
  prevFen: string | null;
  /** The board before their last move (`FocusBoard.beforeTheirMove`). */
  beforeTheirMove: string | null;
  /** The ply the user's next move will be (1-based, `GameRecord.promptedPlies`). */
  ply: number;
  student: Color;
  lines: readonly ReadLine[] | null;
  chances: FocusChance[];
  /** The coach's last move was steered to pose the defend seat. */
  steered: boolean;
  /** The coach's last move was a plant (`focusPlant`): a chance in that seat
   *  here counts half, like a steered one. */
  planted: PlantedSeat;
  /** ONE READ FOR THE PLANTED BOARD (prod focus audit 2026-11-09): the read
   *  the plant proved its chance on. The planted seat's chances are posed from
   *  it as well as from the board's own read, so a student who moves before
   *  the board's read lands still meets the chance, and a later read may add
   *  chances but never takes the planted one away. Null off a planted board. */
  plantLines: readonly ReadLine[] | null;
  /** A question was asked on this board. */
  prompted: boolean;
  /** The chance a question was asked about OUT LOUD on this board (the
   *  opening ask, or one carried open from a spoken question). Its find is
   *  the only one ever spoken: David 2026-10-22, "only fire when the user
   *  misses a move — say nothing if the user finds the right move without
   *  the prompt". */
  askedChance: string | null;
  /** The lead chance this board's question row was written for: the board is
   *  read again when the engine's lines land (`read`), and its question is one
   *  decision, written once — a second row only if the lead itself changed. */
  questioned: string | null;
}

interface PauseState {
  /** The focus chance the move missed — null for a deciding blunder. */
  chance: FocusChance | null;
  fenBefore: string;
  ply: number;
  /** The move that missed it, for the record. */
  san: string;
  /** 0 = awaiting the first decision; 1 = taken back, a retry is owed;
   *  2 = missed again, awaiting Show me / Play on (rung 0). */
  retries: 0 | 1 | 2;
  /** Prompted when the miss happened (an asked board). */
  prompted: boolean;
  steered: boolean;
  planted: boolean;
  /** A castling STOP: the board "Go back and castle" rewinds to, and how
   *  many of the student's moves that takes back (named on the button). */
  castle?: CastleBoard;
  castleMoves?: number;
  /** The other chances the same move missed (the clue named the lead). They
   *  wait with the pause and are judged on the move that stands: Play on
   *  files them; a retry judges them again, told. */
  others?: ReadonlyArray<{ chance: FocusChance; steered: boolean; planted: boolean }>;
}

/** THE CASTLING WATCH's game state (`castlingWatch`, PLAN.md item 5). */
interface CastleState {
  /** The early reminder was said (once a game). */
  reminded: boolean;
  /** Boards the student moved from with castling ready — the rewind's targets. */
  boards: CastleBoard[];
  /** A costly move held while the page reads the what-if. */
  probe: { fenBefore: string; san: string; ply: number; student: Color; probe: CastleProbe } | null;
}

/** One castling-watch decision, for the audit (`castle-watch`). */
export interface CastleRow {
  ply: number;
  /** `ahead-quiet`: the look-ahead held — castling was in the read and the
   *  move skipped it; `drop` is then castling's gap over the next listed move. */
  verdict: 'stop' | 'quiet' | 'reminder' | 'no-read' | 'ahead-quiet';
  side: CastleSide | null;
  bestCp: number | null;
  realCp: number | null;
  whatIfCp: number | null;
  /** What the move cost, and how much of it the castled king would have held. */
  drop: number | null;
  gain: number | null;
  losing: boolean;
  attack: boolean;
  /** The board ply "Go back and castle" would rewind to, or null — and how
   *  many of the student's moves that is. */
  rewindPly: number | null;
  rewindMoves: number | null;
  /** Why the STOP: the board wanted castling by a pawn over everything else
   *  (`urgent`, the look-ahead), or the castled what-if held the cost
   *  (`what-if`, the backstop). On an `ahead-quiet` row, why the look-ahead
   *  held: the gap was under the bar (`under-bar`), or the move hung material
   *  (`hung`, the tactics focus's). Null otherwise. */
  why: 'urgent' | 'what-if' | 'under-bar' | 'hung' | null;
}

/** A chance missed this game, for the recap's Play it out. */
export interface MissedChance {
  ply: number;
  fenBefore: string;
  seat: FocusSeat;
  kind: FocusChance['kind'];
  tag: MisconceptionTagId;
  difficulty: ChanceDifficulty;
  /** The engine's line from the board before (UCI, student first), when known. */
  line: readonly string[] | null;
  /** How many plies of `line` Play it out walks (`solvePlies`). */
  solve: number;
  /** "Move 14 — a loose piece of theirs". Never the answer. */
  label: string;
}

/** Plies between two questions asked before a move: three moves each side. */
export const ASK_SPACING_PLIES = 6;

export interface FocusRunState {
  setup: FocusSetup | null;
  /** The ply of the last question asked before a move (`askLine`): the next
   *  waits `ASK_SPACING_PLIES` (David 2026-12-06: "No fire hose" — "Check
   *  your pieces — is anything loose?" was asked three times in a few moves). */
  lastAskPly: number | null;
  /** THE SKILLS FOUND THIS GAME, counted per record tag: two finds of a skill
   *  and the coach asks it no more this game (`coachMoment.momentDial`). */
  found: Partial<Record<MisconceptionTagId, number>>;
  board: BoardState | null;
  pause: PauseState | null;
  decidingUsed: boolean;
  /** Chances left OPEN by the last move (a check, or material taken
   *  elsewhere, with the piece still to be won): the same decision is judged
   *  on the next move, so it keeps the flags it was first posed with — a
   *  question the coach asked stays prompted until it is answered. */
  carried: Array<{ key: string; prompted: boolean; steered: boolean; asked: boolean }>;
  tally: Record<FocusSeat, SeatTally>;
  /** Unprompted answers to chances at least as hard as the rung (either
   *  seat) — what moves the rung. */
  atRung: { found: number; missed: number };
  missed: MissedChance[];
  /** The coach's planted chances this game (`focusPlant`). */
  plant: PlantState;
  castle: CastleState;
  /** The tempo run (`tempoRun`): moves that made them react, in a row. */
  tempo: TempoRun;
  /** The positions after the user's moves that stood, by the board's ply — a
   *  move that brings one back is no tempo move (a rewind drops its own). */
  stood: readonly { ply: number; key: string }[];
  /** The user's last move, judged in `moved`: it joins the run once it STOOD —
   *  the coach replied and the next board came. A retry replaces it; a castle
   *  rewind drops it. (The board event's `prevFen` is the board the user moved
   *  FROM — the motif reader's "your last turn" — so the move is kept here.) */
  lastMove: { fenBefore: string; san: string; student: Color; lines: readonly ReadLine[] | null } | null;
  /** A line was said about the user's last move (a clue, a STOP, a credit…):
   *  a run that move ended is left for the recap, never said on top of it. */
  spoke: boolean;
  /** ONE FOCUS PER PHASE (`focusRotation`): the game's phase now, read by
   *  the ONE phase detector (`detectPhaseTransition`) on the student's moves,
   *  and its ledger. */
  phase: MissionPhase;
  phaseFlags: PhaseTransitionState;
  /** The opening focus's scores so far (`openingJudge`). */
  opening: OpeningJudgeState;
  /** An attack on their king has been on the board this middlegame (natural
   *  or the coach's plant, `attackPlant`): the attack focus's plant is met. */
  attackShown: boolean;
}

/** What a focus find pays, by what was found — the same reward vocabulary
 *  as every other surface. `rank` picks the one reward when one move finds
 *  two things. Exhaustive: a new chance kind fails to compile until priced. */
const FIND_REWARD: Record<FocusChance['kind'], { reward: RewardKind; rank: number }> = {
  save: { reward: 'saved', rank: 2 },
  leave: { reward: 'saved', rank: 2 },
  allow: { reward: 'saved', rank: 2 },
  motif: { reward: 'saved', rank: 2 },
  take: { reward: 'punished', rank: 3 },
  shot: { reward: 'punished', rank: 3 },
  'mate-threat': { reward: 'onlyMove', rank: 4 },
  'mate-for-you': { reward: 'onlyMove', rank: 4 },
};
/** A find on the retry, after a taught miss: the smaller celebration. */
export const RETRY_REWARD: RewardKind = 'missionRetry';
/** A tempo run that ended well: the starburst and the coin (David 2026-10-22). */
const TEMPO_RUN_REWARD: RewardKind = 'tempoRun';
/** A longer tempo run than any game before it, on the recap. */
const TEMPO_BEST_REWARD: RewardKind = 'newBest';
/** The lines about the user's own move: one of these said, and a run the
 *  move ended waits for the recap. */
const MOVE_LINES: ReadonlySet<SayLine> = new Set<SayLine>(['credit', 'clue', 'shown', 'deciding', 'castle-stop', 'castle-reminder', 'phase-miss']);
/** A rung-up: its own moment (David 2026-10-22: "Make sure the dopamine tools
 *  are linked"). */
const RUNG_UP_REWARD: RewardKind = 'levelUp';

function toSquare(fen: string, san: string): string | null {
  try { return new Chess(fen).move(san).to; } catch { return null; }
}

function boardAfter(fen: string, san: string): string | null {
  try { const c = new Chess(fen); c.move(san); return c.fen(); } catch { return null; }
}

const EMPTY_TALLY = (): Record<FocusSeat, SeatTally> => ({
  defend: { posed: 0, found: 0, missed: 0, steered: 0 },
  exploit: { posed: 0, found: 0, missed: 0, steered: 0 },
});

const NO_CASTLE: CastleState = { reminded: false, boards: [], probe: null };

export const FOCUS_IDLE: FocusRunState = { setup: null, lastAskPly: null, found: {}, board: null, pause: null, decidingUsed: false, carried: [], tally: EMPTY_TALLY(), atRung: { found: 0, missed: 0 }, missed: [], plant: NO_PLANTS, castle: NO_CASTLE, tempo: NO_RUN, stood: [], lastMove: null, spoke: false, phase: 'opening', phaseFlags: createPhaseTransitionState(), opening: NO_OPENING_JUDGE, attackShown: false };

export type FocusEvent =
  | { kind: 'start'; setup: FocusSetup }
  | { kind: 'stop' }
  /** The user is to move on this board. */
  | { kind: 'board'; fen: string; prevFen: string | null; beforeTheirMove: string | null; ply: number; student: Color; lines: readonly ReadLine[] | null; steered: boolean; planted: PlantedSeat; plantLines: readonly ReadLine[] | null }
  /** An engine read landed for the board the user is on. */
  | { kind: 'read'; fen: string; lines: readonly ReadLine[] }
  /** The user moved (before the coach replies). */
  | { kind: 'moved'; move: FocusMove }
  | { kind: 'try-again' }
  | { kind: 'play-on' }
  /** The student tapped Show me after a second miss (rung 0). */
  | { kind: 'show-me' }
  /** The page read the castling probe's boards (the student's view, cp; null
   *  when a read failed). */
  | { kind: 'castle-read'; fenBefore: string; realCp: number | null; whatIfCp: number | null }
  | { kind: 'game-over'; at: number };

export type SayLine = 'announce' | 'ask' | 'credit' | 'clue' | 'shown' | 'deciding' | 'end' | 'rung-up' | 'castle-stop' | 'castle-reminder' | 'tempo-had' | 'tempo-let-off' | 'phase-miss';

export interface FocusTurnRow {
  ply: number;
  focus: FocusId;
  seat: FocusSeat;
  kind: FocusChance['kind'];
  /** The skill row the chance is scored under (a motif's own tag), so an
   *  audit can hold that only OPEN motif levels are asked (WO-MOTIFS-01). */
  tag: MisconceptionTagId;
  /** That row's motif level, null for a skill that is not a motif row. */
  level: MotifLevel | null;
  outcome: ChanceVerdict;
  spoke: 'credit' | 'clue' | 'shown' | 'deciding' | 'none';
  prompted: boolean;
  steered: boolean;
  /** A chance the coach planted (`focusPlant`). */
  planted: boolean;
  /** How hard the chance was to find (`ChanceDifficulty`, the rung scale). */
  difficulty: ChanceDifficulty;
  /** The game's rung. */
  rung: TacticsRung;
  /** The board held for the student (a pause), or the coach replied. */
  held: boolean;
  retry: boolean;
  /** The reward this row fired (coins + burst), or null. */
  reward: RewardKind | null;
}

export interface FocusResult {
  focus: FocusId;
  rung: TacticsRung;
  tally: Record<FocusSeat, SeatTally>;
  /** Unprompted answers at the rung — what moves the rung. */
  atRung: { found: number; missed: number };
  /** The first chance on your side at your rung, or null: the guarantee was
   *  not met (the game ended first — logged, never assumed). */
  presented: PlantState['presented'];
  /** The next game's rung, and the step this game took. */
  next: { rung: TacticsRung; step: 'up' | 'back' | null };
  /** "2 of 3 finds to Intermediate", or null at the top. */
  progress: string | null;
  missed: MissedChance[];
  /** The longest tempo run this game, the best before it, and whether it beat
   *  it (a run of two or more). */
  tempo: { longest: number; best: number; newBest: boolean };
  /** The patterns owed to the next game, the most recent miss first, each
   *  with its seat (`PlantState.owed`): the next game plants the head of each. */
  carry: OwedPattern[];
  /** The skill each phase the game reached taught (`focusRotation`): the
   *  next game's rotation moves on from it. */
  phases: Partial<Record<MissionPhase, MisconceptionTagId>>;
}

export type FocusEffect =
  | { kind: 'say'; text: string; line: SayLine }
  /** The process cue was asked before the move (logged on the learn-turn row). */
  | { kind: 'process-cue'; ply: number; text: string; gapCp: number; threatState: HeatState }
  /** This ply was prompted: the page files it in `promptedPlies`. */
  | { kind: 'prompt'; ply: number }
  /** A steered chance: the page files the ply in `steeredPlies`. */
  | { kind: 'steered'; ply: number }
  | { kind: 'record'; chance: FocusChance; outcome: 'held' | 'broken'; fen: string; san: string; prompted: boolean; steered: boolean; takenBack: boolean }
  /** A phase focus's skill scored on the student's move (`openingJudge`,
   *  `kingAttackJudge`, `endgameTechniqueJudge`): the lane-evidence door. */
  | { kind: 'record-skill'; tag: MisconceptionTagId; outcome: 'held' | 'broken'; fen: string; san: string; steered: boolean; phase: MissionPhase; spoke: boolean }
  /** A deciding blunder taken back: the page files the miss under its classified tag. */
  | { kind: 'record-deciding'; fen: string; san: string }
  /** Stop before the coach replies; the banner offers its buttons. */
  | { kind: 'hold'; deciding: boolean }
  | { kind: 'undo' }
  /** A move the COACH stopped and the student took back (Try again, "want it
   *  back?", Go back and castle) is still a first-try miss: the page files it
   *  to the mistake puzzles when its grade is a mistake or worse (David
   *  2026-10-23: "If the user missed it the first time in the game it should
   *  go to puzzles" — the student's own Takeback is not one). */
  /** The miss the student took back, filed as a puzzle with how to spot it
   *  next time (`spotLine`; null when nothing specific can be said). */
  | { kind: 'taken-back'; fen: string; san: string; spot: string | null }
  | { kind: 'show'; uci: string; fen: string }
  /** Let the coach reply to the move that stands; `punish` = a focus miss stands. */
  | { kind: 'reply'; punish: boolean }
  | { kind: 'turn'; row: FocusTurnRow }
  /** THE QUESTION BEFORE THE MOVE, decided (C2/C3): one row per board with a
   *  chance — whether it was asked, and the record that decided it. */
  | { kind: 'question'; row: FocusQuestionRow }
  /** THE REWARD LAYER, TIED TO THE FOCUS (David 2026-10-22: "make sure the
   *  dopamine tools are working here as well … tie them into the focus"): a
   *  focus find fires its coins and burst; `null` is a miss, which breaks the
   *  streak. In a focus game nothing else rewards (checkmate aside). */
  | { kind: 'reward'; reward: RewardKind | null; square: string | null; ply: number; label?: string }
  /** THE CASTLING WATCH: hold the move and read these boards, then send
   *  `castle-read`. */
  | { kind: 'probe'; probe: CastleProbe }
  /** A castling STOP: the miss filed as `king-stuck-center`. */
  | { kind: 'record-castle'; fen: string; san: string }
  /** "Go back and castle": take back to the board the student's move at
   *  `ply` is played from. */
  | { kind: 'rewind'; ply: number }
  | { kind: 'castle-row'; row: CastleRow }
  | { kind: 'end'; text: string; result: FocusResult };

export interface FocusStep { state: FocusRunState; effects: FocusEffect[] }

/** The question before the student's move, decided by the record of the
 *  chance's skill (`learn-focus-question`). */
export interface FocusQuestionRow {
  ply: number;
  seat: FocusSeat;
  kind: FocusChance['kind'];
  tag: MisconceptionTagId;
  /** The skill's record state at the start of the game. */
  state: HeatState;
  /** Finds of the skill earlier this game. */
  foundThisGame: number;
  dial: MomentDial;
  asked: boolean;
}

/** The dial for a chance: its skill's record state, then this game's finds. */
export function chanceDial(setup: FocusSetup, found: FocusRunState['found'], ch: FocusChance): { state: HeatState; foundThisGame: number; dial: MomentDial } {
  const state = setup.tagStates[ch.tag] ?? 'grey';
  const foundThisGame = found[ch.tag] ?? 0;
  return { state, foundThisGame, dial: momentDial(state, foundThisGame) };
}

function sameBoard(a: string, b: string): boolean {
  return a.split(' ').slice(0, 4).join(' ') === b.split(' ').slice(0, 4).join(' ');
}

/** The chance a rung-0 game asks first: yours when there is one (the
 *  promised chance), else theirs. */
function leadChance(chances: readonly FocusChance[]): FocusChance | null {
  return chances.find((c) => c.seat === 'exploit') ?? (chances.length > 0 ? chances[0] : null);
}

function withTally(t0: Record<FocusSeat, SeatTally>, seat: FocusSeat, v: 'found' | 'missed', steered: boolean): Record<FocusSeat, SeatTally> {
  const t = { defend: { ...t0.defend }, exploit: { ...t0.exploit } };
  t[seat].posed += 1;
  t[seat][v] += 1;
  if (steered) t[seat].steered += 1;
  return t;
}

/** An unprompted answer to a chance at the rung moves the rung. */
function withRung(r: FocusRunState['atRung'], ch: FocusChance, v: 'found' | 'missed', prompted: boolean, rung: TacticsRung): FocusRunState['atRung'] {
  if (prompted || ch.difficulty < rung) return r;
  return v === 'found' ? { ...r, found: r.found + 1 } : { ...r, missed: r.missed + 1 };
}

function missedOf(ch: FocusChance, ply: number, fenBefore: string): MissedChance {
  return { ply, fenBefore, seat: ch.seat, kind: ch.kind, tag: ch.tag, difficulty: ch.difficulty, line: ch.line ?? (ch.answerUci ? [ch.answerUci] : null), solve: solvePlies(ch, fenBefore), label: recapLabel(ch, ply) };
}

/** A miss puts its pattern, in its seat, at the head of what is owed (#158). */
function owedAfterMiss(owed: readonly OwedPattern[], miss: OwedPattern): OwedPattern[] {
  return [miss, ...owed.filter((o) => o.seat !== miss.seat || o.tag !== miss.tag)];
}

/** A chance of this pattern, in its seat (yours only at your rung). */
function poses(c: FocusChance, o: OwedPattern, rung: TacticsRung, ply: number, targetPly: number): boolean {
  if (c.seat !== o.seat || (c.tag !== o.tag && c.setupTag !== o.tag)) return false;
  return o.seat === 'defend' || presents(c, rung, ply, targetPly);
}

/** Recompute the board's chances and decide whether to ask. */
function onBoard(s: FocusRunState, b: BoardState): FocusStep {
  const setup = s.setup;
  if (!setup) return { state: s, effects: [] };
  // THE ATTACK ON THE KING has been on the board (the middlegame's attack
  // focus, `attackPlant`): read by the same question the move is scored by.
  if (!s.attackShown && s.phase === 'middlegame' && (attackPosed(b.fen, b.lines) || attackPosed(b.fen, b.plantLines))) s = { ...s, attackShown: true };
  const open = new Set(setup.levels);
  const read = (lines: readonly ReadLine[] | null): FocusChance[] => chancesAt({ fen: b.fen, prevFen: b.prevFen, beforeTheirMove: b.beforeTheirMove, student: b.student, lines }, open);
  const own = read(b.lines);
  const planted = b.planted && b.plantLines ? read(b.plantLines).filter((c) => c.seat === b.planted && !own.some((x) => x.key === c.key)) : [];
  const chances = [...own, ...planted];
  // THE GUARANTEE (focusPlant): the first chance on your side at your rung —
  // the board's own or the coach's plant — presents the focus this game.
  const shown = s.plant.presented ? null : chances.find((c) => presents(c, setup.rung, b.ply, setup.targetPly)) ?? null;
  if (shown) s = { ...s, plant: { ...s.plant, presented: { ply: b.ply, difficulty: shown.difficulty } } };
  // A carried pattern is on the board (planted or natural; yours at your
  // rung): it came back — what you do with it decides whether it is owed on.
  const back = s.plant.carry.filter((o) => chances.some((c) => poses(c, o, setup.rung, b.ply, setup.targetPly)));
  if (back.length > 0) s = { ...s, plant: { ...s.plant, carry: s.plant.carry.filter((o) => !back.includes(o)) } };
  const effects: FocusEffect[] = [];
  let prompted = b.prompted;
  let steered = b.steered;
  let askedChance = b.askedChance;
  let questioned = b.questioned;
  const carried = s.carried.filter((c) => chances.some((ch) => ch.key === c.key));
  if (chances.length > 0) {
    if (!steered && carried.some((c) => c.steered)) steered = true;
    if ((steered && chances.some((c) => c.seat === 'defend')) || (b.planted && chances.some((c) => c.seat === b.planted))) effects.push({ kind: 'steered', ply: b.ply });
    if (!prompted && carried.some((c) => c.prompted)) { prompted = true; effects.push({ kind: 'prompt', ply: b.ply }); }
    askedChance = askedChance ?? carried.find((c) => c.asked)?.key ?? null;
    // THE QUESTION BEFORE THE MOVE FOLLOWS THE RECORD (WO-COACH-NEXT-TO-YOU-01
    // C2/C3, replacing "rung 0 asks its first chance, then the coach goes
    // quiet"): the board's lead chance is asked — the target and the habit,
    // never the move — when its skill is red or grey on the student's record
    // and not found twice this game; amber and green are not asked. One
    // question a board; a question already open (carried) is not asked again.
    const lead = leadChance(chances);
    if (lead) {
      const d = chanceDial(setup, s.found, lead);
      const spaced = s.lastAskPly === null || b.ply - s.lastAskPly >= ASK_SPACING_PLIES;
      const ask = d.dial === 'ask-first' && askedChance === null && spaced;
      if (ask) {
        askedChance = lead.key;
        s = { ...s, lastAskPly: b.ply };
        effects.push({ kind: 'say', text: askLine(lead, b.ply), line: 'ask' });
        if (!prompted) { prompted = true; effects.push({ kind: 'prompt', ply: b.ply }); }
      }
      if (questioned !== lead.key) {
        effects.push({ kind: 'question', row: { ply: b.ply, seat: lead.seat, kind: lead.kind, tag: lead.tag, ...d, asked: ask || askedChance === lead.key } });
        questioned = lead.key;
      }
    }
  }
  // THE PROCESS CUE (COACH-PERSONA §3): at a real decision, for a student
  // whose threat check is red or grey, one fixed question about the process —
  // never the threat, a piece or a square. Shares the focus's spacing, and
  // never on a board the focus asked on.
  {
    const cue = processCue({
      fen: b.fen, student: b.student, ply: b.ply, lines: b.lines, threatState: setup.seatStates.defend,
      lastAskPly: s.lastAskPly, askedHere: askedChance !== null, spacing: ASK_SPACING_PLIES,
    });
    if (cue) {
      s = { ...s, lastAskPly: b.ply };
      effects.push({ kind: 'say', text: cue.text, line: 'ask' });
      effects.push({ kind: 'process-cue', ply: b.ply, text: cue.text, gapCp: cue.gapCp, threatState: setup.seatStates.defend });
      if (!prompted) { prompted = true; effects.push({ kind: 'prompt', ply: b.ply }); }
    }
  }
  return { state: { ...s, board: { ...b, chances, prompted, steered, askedChance, questioned } }, effects };
}

/** How to spot the chance next time, read off the board it stood on (the
 *  board's own last move is the trigger) and the move that missed it. */
function spotOf(s: FocusRunState, chance: FocusChance, fenBefore: string, missSan: string): string | null {
  const beforeTheirMove = s.board && sameBoard(s.board.fen, fenBefore) ? s.board.beforeTheirMove : null;
  return spotLine(chance, { beforeTheirMove, fen: fenBefore, move: { fenBefore, san: missSan } });
}

/** A decision still open when the game ended STOOD: it is filed as Play on
 *  would have filed it, and listed on the card (prod record 2026-10-23: a game
 *  ended with Try again / Play on still up — the miss was in the tally and the
 *  end line, and on neither the record nor the card). A retry in progress
 *  was filed at Try again; a second miss was filed and listed when played. */
function closeOpenPause(s: FocusRunState): { missed: MissedChance[]; effects: FocusEffect[] } {
  const p = s.pause;
  if (!p || p.castle || !p.chance || p.retries === 2) return { missed: s.missed, effects: [] };
  const effects: FocusEffect[] = [];
  if (p.retries === 0) {
    effects.push({ kind: 'record', chance: p.chance, outcome: 'broken', fen: p.fenBefore, san: p.san, prompted: p.prompted, steered: p.steered, takenBack: false });
    for (const o of p.others ?? []) effects.push({ kind: 'record', chance: o.chance, outcome: 'broken', fen: p.fenBefore, san: p.san, prompted: p.prompted, steered: o.steered, takenBack: false });
  }
  const missed = [...s.missed, missedOf(p.chance, p.ply, p.fenBefore), ...(p.others ?? []).map((o) => missedOf(o.chance, p.ply, p.fenBefore))];
  return { missed, effects };
}

function endOf(open: FocusRunState, at: number): FocusStep {
  const setup = open.setup;
  if (!setup) return { state: open, effects: [] };
  const closed = closeOpenPause(open);
  const s: FocusRunState = { ...open, missed: closed.missed, pause: null };
  const thisGame: RungGame = { rung: setup.rung, found: s.atRung.found, missed: s.atRung.missed, at };
  const next = rungFrom([...setup.window, thisGame], setup.rung);
  const text = endLine({ yours: s.tally.exploit, theirs: s.tally.defend, presented: !!s.plant.presented });
  // A run still going when the game ended counts too.
  const longest = Math.max(s.tempo.longest, s.tempo.length);
  const newBest = longest >= TEMPO_RUN_MIN && longest > setup.tempoBest;
  const result: FocusResult = {
    focus: setup.focus, rung: setup.rung, tally: s.tally, atRung: s.atRung, presented: s.plant.presented, carry: s.plant.owed,
    next: { rung: next.rung, step: next.step },
    // A rung-up is said on the card too, ahead of the count toward the next.
    progress: next.step === 'up' ? [rungUpLine(next.rung), rungProgressLine(next)].filter(Boolean).join(' ') : rungProgressLine(next),
    missed: s.missed,
    tempo: { longest, best: setup.tempoBest, newBest },
    phases: Object.fromEntries(PHASES.slice(0, PHASES.indexOf(s.phase) + 1).map((p) => [p, setup.phases[p].skill])),
  };
  const effects: FocusEffect[] = [...closed.effects, { kind: 'say', text, line: 'end' }];
  if (newBest) effects.push({ kind: 'reward', reward: TEMPO_BEST_REWARD, square: null, ply: s.board?.ply ?? 0, label: `NEW BEST · TEMPO RUN ×${longest}` });
  if (next.step === 'up') {
    const up = rungUpLine(next.rung);
    effects.push({ kind: 'say', text: up, line: 'rung-up' });
    effects.push({ kind: 'reward', reward: RUNG_UP_REWARD, square: null, ply: s.board?.ply ?? 0, label: up.replace(/!$/, '').toUpperCase() });
  }
  effects.push({ kind: 'end', text, result });
  return { state: s, effects };
}

export function stepFocus(s: FocusRunState, e: FocusEvent): FocusStep {
  const step = stepInner(s, e);
  // A line about the user's move was said: a run that move ends waits for
  // the recap. Reset when the next board comes.
  if (e.kind !== 'board' && e.kind !== 'start' && step.effects.some((x) => x.kind === 'say' && MOVE_LINES.has(x.line))) {
    return { ...step, state: { ...step.state, spoke: true } };
  }
  return step;
}

/** The tempo run after the user's move that stood (`lastMove`, the coach has
 *  replied), and the line when a run of two or more ended. A run ended on a
 *  move a line was already said about waits for the recap. */
function tempoAfter(s: FocusRunState): { tempo: TempoRun; stood: FocusRunState['stood']; effects: FocusEffect[] } {
  const b = s.board;
  const m = s.lastMove;
  if (!b || !m || !sameBoard(m.fenBefore, b.fen)) return { tempo: { ...s.tempo, length: 0 }, stood: s.stood, effects: [] };
  const { run, ended } = stepRun(s.tempo, { ...m, seen: new Set(s.stood.map((x) => x.key)) });
  const after = boardAfter(m.fenBefore, m.san);
  const stood = after ? [...s.stood, { ply: b.ply, key: positionKey(after) }] : s.stood;
  if (!ended || s.spoke) return { tempo: run, stood, effects: [] };
  if (ended.letOff) return { tempo: run, stood, effects: [{ kind: 'say', text: TEMPO_LET_OFF_LINE, line: 'tempo-let-off' }] };
  return {
    tempo: run,
    stood,
    effects: [
      { kind: 'say', text: TEMPO_HAD_LINE, line: 'tempo-had' },
      { kind: 'reward', reward: TEMPO_RUN_REWARD, square: null, ply: b.ply, label: `TEMPO RUN ×${ended.length}` },
    ],
  };
}

function stepInner(s: FocusRunState, e: FocusEvent): FocusStep {
  switch (e.kind) {
    case 'start':
      return {
        // THE MISSES THAT CAME BACK (#158): the head of each seat in what
        // past games left owed is this game's to put on the board; the whole
        // list is owed on.
        state: { ...FOCUS_IDLE, setup: e.setup, tally: EMPTY_TALLY(), plant: { ...NO_PLANTS, carry: carryHeads(e.setup.carry), owed: [...e.setup.carry] } },
        effects: [{ kind: 'say', text: e.setup.line, line: 'announce' }],
      };
    case 'stop':
      return { state: FOCUS_IDLE, effects: [] };
    case 'board': {
      if (!s.setup || s.pause) return { state: s, effects: [] };
      // THE TEMPO RUN: the user's last move stood (the coach replied to it),
      // so it joins the run — or ends it, said in the past tense.
      const run = tempoAfter(s);
      // A PLANTED board is a plant made: counted, and the spacing runs from here.
      const plant = e.planted ? { ...s.plant, count: s.plant.count + 1, flips: s.plant.flips + (e.planted === 'defend' ? 1 : 0), lastPly: e.ply } : s.plant;
      // A board with castling ready is where "Go back and castle" can return to.
      const castle = castleReady(e.fen, e.student)
        ? { ...s.castle, boards: [...s.castle.boards.filter((x) => x.ply < e.ply), { ply: e.ply, fen: e.fen, prevFen: e.prevFen, beforeTheirMove: e.beforeTheirMove, lines: e.lines }] }
        : s.castle;
      const next = onBoard({ ...s, plant, castle, tempo: run.tempo, stood: run.stood, lastMove: null, spoke: false }, { fen: e.fen, prevFen: e.prevFen, beforeTheirMove: e.beforeTheirMove, ply: e.ply, student: e.student, lines: e.lines, chances: [], steered: e.steered, planted: e.planted, plantLines: e.plantLines, prompted: false, askedChance: null, questioned: null });
      return { state: next.state, effects: [...run.effects, ...next.effects] };
    }
    case 'read': {
      if (!s.setup || s.pause || !s.board || !sameBoard(s.board.fen, e.fen)) return { state: s, effects: [] };
      const boards = s.castle.boards.map((x) => (sameBoard(x.fen, e.fen) ? { ...x, lines: e.lines } : x));
      return onBoard({ ...s, castle: { ...s.castle, boards } }, { ...s.board, lines: e.lines });
    }
    case 'moved': return withPhaseFocus(s, onMoved(s, e.move), e.move);
    case 'try-again': {
      const p = s.pause;
      if (!p || p.retries !== 0) return { state: s, effects: [] };
      if (p.castle) return goBackAndCastle(s, p.castle);
      const effects: FocusEffect[] = [{ kind: 'undo' }, { kind: 'taken-back', fen: p.fenBefore, san: p.san, spot: p.chance ? spotOf(s, p.chance, p.fenBefore, p.san) : null }];
      // The miss is the user's, taken back: still on the record, unprompted
      // unless the board was asked.
      if (p.chance) effects.push({ kind: 'record', chance: p.chance, outcome: 'broken', fen: p.fenBefore, san: p.san, prompted: p.prompted, steered: p.steered, takenBack: true });
      else effects.push({ kind: 'record-deciding', fen: p.fenBefore, san: p.san });
      for (const o of p.others ?? []) effects.push({ kind: 'record', chance: o.chance, outcome: 'broken', fen: p.fenBefore, san: p.san, prompted: p.prompted, steered: o.steered, takenBack: true });
      // The retry was told the moment: prompted.
      effects.push({ kind: 'prompt', ply: p.ply });
      const board = s.board ? { ...s.board, prompted: true } : null;
      return { state: { ...s, board, pause: { ...p, retries: 1, prompted: true } }, effects };
    }
    case 'play-on': {
      const p = s.pause;
      if (!p || p.retries === 1) return { state: s, effects: [] };
      // A castling STOP played on: the miss was filed when it was said; the
      // coach shows why.
      if (p.castle) return { state: { ...s, pause: null }, effects: [{ kind: 'reply', punish: true }] };
      const effects: FocusEffect[] = [];
      // A first decision's miss is recorded here; a second miss was recorded
      // when it was played.
      if (p.chance && p.retries === 0) effects.push({ kind: 'record', chance: p.chance, outcome: 'broken', fen: p.fenBefore, san: p.san, prompted: p.prompted, steered: p.steered, takenBack: false });
      const others = p.retries === 0 ? p.others ?? [] : [];
      for (const o of others) effects.push({ kind: 'record', chance: o.chance, outcome: 'broken', fen: p.fenBefore, san: p.san, prompted: p.prompted, steered: o.steered, takenBack: false });
      const missed = [...s.missed, ...(p.chance && p.retries === 0 ? [missedOf(p.chance, p.ply, p.fenBefore)] : []), ...others.map((o) => missedOf(o.chance, p.ply, p.fenBefore))];
      effects.push({ kind: 'reply', punish: !!p.chance });
      return { state: { ...s, missed, pause: null }, effects };
    }
    case 'show-me': {
      const p = s.pause;
      if (!p || p.retries !== 2 || !p.chance) return { state: s, effects: [] };
      const effects: FocusEffect[] = [];
      if (p.chance.answerUci) effects.push({ kind: 'show', uci: p.chance.answerUci, fen: p.fenBefore });
      effects.push({ kind: 'say', text: [shownLine(p.chance), spotOf(s, p.chance, p.fenBefore, p.san)].filter(Boolean).join(' '), line: 'shown' });
      effects.push({ kind: 'turn', row: row(s, p.chance, p.ply, 'missed', 'shown', true, p.steered, p.planted, false, true, null) });
      effects.push({ kind: 'reply', punish: true });
      return { state: { ...s, pause: null }, effects };
    }
    case 'castle-read': return onCastleRead(s, e);
    case 'game-over': return s.setup ? endOf(s, e.at) : { state: s, effects: [] };
  }
}

/** The castling probe's boards came back: STOP, or the move goes on. */
function onCastleRead(s: FocusRunState, e: Extract<FocusEvent, { kind: 'castle-read' }>): FocusStep {
  const pr = s.castle.probe;
  if (!s.setup || !pr || !sameBoard(pr.fenBefore, e.fenBefore)) return { state: s, effects: [] };
  const realCp = e.realCp ?? pr.probe.realCp;
  const base: CastleRow = { ply: pr.ply, verdict: 'no-read', side: pr.probe.side, bestCp: pr.probe.bestCp, realCp, whatIfCp: e.whatIfCp, drop: null, gain: null, losing: false, attack: false, rewindPly: null, rewindMoves: null, why: null };
  const cleared: FocusRunState = { ...s, castle: { ...s.castle, probe: null } };
  const move = { fenBefore: pr.fenBefore, san: pr.san, student: pr.student };
  const movedFrom = s.castle.boards.find((x) => sameBoard(x.fen, pr.fenBefore))?.lines ?? null;
  if (realCp === null || e.whatIfCp === null) return goOn(cleared, move, pr.ply, [{ kind: 'castle-row', row: base }], movedFrom);
  const v = castleVerdict({ bestCp: pr.probe.bestCp, realCp, whatIfCp: e.whatIfCp });
  if (!v.stop) return goOn(cleared, move, pr.ply, [{ kind: 'castle-row', row: { ...base, verdict: 'quiet', drop: v.drop, gain: v.gain } }], movedFrom);
  // The rewind goes to a board BEFORE this move — never forward — where
  // castling was sound, and only so far back.
  const found = rewindTarget(s.castle.boards.filter((b) => b.ply <= pr.ply), pr.student);
  const target = found && rewindMoves(pr.ply, found.ply) <= REWIND_MAX_MOVES ? found : null;
  return castleStop(cleared, { ...pr, realCp }, { ...base, drop: v.drop, gain: v.gain, why: 'what-if' }, target);
}

/** THE STOP, whichever look caught it: filed, said with the ask when a board
 *  to go back to exists (naming how many moves), the board held; else the
 *  coach shows why. */
function castleStop(s: FocusRunState, pr: { fenBefore: string; san: string; ply: number; realCp: number }, base: CastleRow, target: CastleBoard | null): FocusStep {
  // "Because of that you're now in a losing position" only when the move took
  // the student there: the best before it was not lost.
  const losing = pr.realCp <= CASTLE_LOSING_CP && base.bestCp !== null && base.bestCp > CASTLE_LOSING_CP;
  const attack = isAttack(pr.fenBefore, pr.san);
  const moves = target ? rewindMoves(pr.ply, target.ply) : null;
  const row: CastleRow = { ...base, verdict: 'stop', losing, attack, rewindPly: target?.ply ?? null, rewindMoves: moves };
  const effects: FocusEffect[] = [
    { kind: 'record-castle', fen: pr.fenBefore, san: pr.san },
    { kind: 'castle-row', row },
    { kind: 'say', text: target && moves ? `${castleStopLine(losing, attack)} ${castleRewindAsk(moves)}` : castleStopLine(losing, attack), line: 'castle-stop' },
    { kind: 'reward', reward: null, square: null, ply: pr.ply },
  ];
  if (!target || !moves) {
    effects.push({ kind: 'reply', punish: true });
    return { state: s, effects };
  }
  effects.push({ kind: 'hold', deciding: false });
  return {
    state: { ...s, pause: { chance: null, fenBefore: pr.fenBefore, ply: pr.ply, san: pr.san, retries: 0, prompted: false, steered: false, planted: false, castle: target, castleMoves: moves } },
    effects,
  };
}

/** No STOP: the early reminder when it is due, then the coach replies. */
function goOn(s: FocusRunState, m: { fenBefore: string; san: string; student: Color }, ply: number, effects: FocusEffect[], lines: readonly ReadLine[] | null): FocusStep {
  let state = s;
  if (reminderDue(m, ply, s.castle.reminded, lines)) {
    state = { ...s, castle: { ...s.castle, reminded: true } };
    effects.push({ kind: 'say', text: CASTLE_REMINDER_LINE, line: 'castle-reminder' });
    effects.push({ kind: 'castle-row', row: { ply, verdict: 'reminder', side: null, bestCp: null, realCp: null, whatIfCp: null, drop: null, gain: null, losing: false, attack: false, rewindPly: null, rewindMoves: null, why: null } });
  }
  effects.push({ kind: 'reply', punish: false });
  return { state, effects };
}

/** "Go back and castle": take back to the board castling was ready on, told
 *  (castling there is prompted and counts neither way). */
function goBackAndCastle(s: FocusRunState, target: CastleBoard): FocusStep {
  // The move the STOP was said on is the miss taken back; the earlier moves
  // the rewind takes with it were never flagged.
  const flagged: FocusEffect[] = s.pause ? [{ kind: 'taken-back', fen: s.pause.fenBefore, san: s.pause.san, spot: s.pause.chance ? spotOf(s, s.pause.chance, s.pause.fenBefore, s.pause.san) : null }] : [];
  // The moves taken back leave the run too.
  const rewound: FocusRunState = { ...s, pause: null, carried: [], tempo: { ...s.tempo, length: 0 }, stood: s.stood.filter((x) => x.ply < target.ply), lastMove: null, castle: { ...s.castle, boards: s.castle.boards.filter((b) => b.ply <= target.ply) } };
  const step = onBoard(rewound, { fen: target.fen, prevFen: target.prevFen, beforeTheirMove: target.beforeTheirMove, ply: target.ply, student: target.fen.split(' ')[1] === 'b' ? 'b' : 'w', lines: target.lines, chances: [], steered: false, planted: null, plantLines: null, prompted: true, askedChance: null, questioned: null });
  return { state: step.state, effects: [{ kind: 'rewind', ply: target.ply }, ...flagged, { kind: 'prompt', ply: target.ply }, ...step.effects] };
}

function onMoved(s0: FocusRunState, m: FocusMove): FocusStep {
  const setup = s0.setup;
  if (!setup) return { state: s0, effects: [{ kind: 'reply', punish: false }] };
  // The move the run will read once it stands (a retry replaces it).
  const s: FocusRunState = { ...s0, lastMove: { fenBefore: m.fenBefore, san: m.san, student: m.student, lines: m.lines ?? s0.board?.lines ?? null } };
  const tier = RUNG_TIERS[setup.rung];
  const b = s.board && sameBoard(s.board.fen, m.fenBefore) ? s.board : null;
  const ply = b?.ply ?? 0;
  const effects: FocusEffect[] = [];
  let state = s;

  // ── A RETRY after Try again: the same decision, judged again ───────────────
  // Only on the same board: a move from another board (the bar's Takeback
  // undid more) is a new decision, never a second answer to the old one.
  if (s.pause && s.pause.retries === 1 && !sameBoard(s.pause.fenBefore, m.fenBefore)) state = { ...s, pause: null };
  if (state.pause && state.pause.retries === 1) {
    const p = state.pause;
    // The other chances the first move missed, judged on the retry (told).
    const othersStood: MissedChance[] = [];
    const othersOpen: FocusRunState['carried'] = [];
    for (const o of p.others ?? []) {
      const ov = judgeChance(o.chance, m);
      // Left open (a level trade, a check): judged on the move that answers it.
      // Its row still closes the first try's: the ledger (`learn-focus-turn`)
      // wrote "missed" at the pause, and prod record game 1 (2026-10-23) read
      // that as a miss left standing when the retry had taken the other piece.
      if (ov === 'exempt') {
        othersOpen.push({ key: o.chance.key, prompted: true, steered: o.steered, asked: false });
        effects.push({ kind: 'turn', row: row(state, o.chance, ply, ov, 'none', true, o.steered, o.planted, false, true, null) });
        continue;
      }
      effects.push({ kind: 'record', chance: o.chance, outcome: ov === 'found' ? 'held' : 'broken', fen: m.fenBefore, san: m.san, prompted: true, steered: o.steered, takenBack: false });
      effects.push({ kind: 'turn', row: row(state, o.chance, ply, ov, 'none', true, o.steered, o.planted, false, true, null) });
      if (ov === 'missed') othersStood.push(missedOf(o.chance, p.ply, p.fenBefore));
    }
    if (othersStood.length > 0 || othersOpen.length > 0) state = { ...state, missed: [...state.missed, ...othersStood], carried: [...state.carried, ...othersOpen] };
    if (p.chance) {
      const v = judgeChance(p.chance, m);
      if (v === 'missed') {
        // A SECOND MISS AT ONE DECISION: never the answer unasked. Rung 0 holds
        // the board for Show me / Play on; rung 1 plays on.
        effects.push({ kind: 'record', chance: p.chance, outcome: 'broken', fen: m.fenBefore, san: m.san, prompted: true, steered: p.steered, takenBack: false });
        effects.push({ kind: 'reward', reward: null, square: null, ply });
        const missed = [...state.missed, missedOf(p.chance, p.ply, p.fenBefore)];
        if (tier.showMe) {
          effects.push({ kind: 'turn', row: row(state, p.chance, ply, v, 'none', true, p.steered, p.planted, true, true, null) });
          effects.push({ kind: 'hold', deciding: false });
          return { state: { ...state, missed, pause: { ...p, san: m.san, retries: 2 } }, effects };
        }
        effects.push({ kind: 'turn', row: row(state, p.chance, ply, v, 'none', true, p.steered, p.planted, false, true, null) });
        effects.push({ kind: 'reply', punish: true });
        return { state: { ...state, missed, pause: null }, effects };
      }
      if (v === 'found') {
        effects.push({ kind: 'record', chance: p.chance, outcome: 'held', fen: m.fenBefore, san: m.san, prompted: true, steered: p.steered, takenBack: false });
        // The moment is past: the credit, then how to spot it next time.
        effects.push({ kind: 'say', text: [creditLine(p.chance, ply, m), spotOf(state, p.chance, p.fenBefore, p.san)].filter(Boolean).join(' '), line: 'credit' });
        effects.push({ kind: 'turn', row: row(state, p.chance, ply, v, 'credit', true, p.steered, p.planted, false, true, RETRY_REWARD) });
        effects.push({ kind: 'reward', reward: RETRY_REWARD, square: toSquare(m.fenBefore, m.san), ply });
        effects.push({ kind: 'reply', punish: false });
        return { state: { ...state, pause: null }, effects };
      }
    }
    // A deciding blunder's retry, or an exempt one: the game goes on. A retry
    // that leaves the question open carries it, told, to the next move — and
    // its row closes the first try's, as the others' do (prod record
    // 2026-10-23: the record kept a miss the card rightly did not list).
    if (p.chance) effects.push({ kind: 'turn', row: row(state, p.chance, ply, 'exempt', 'none', true, p.steered, p.planted, false, true, null) });
    effects.push({ kind: 'reply', punish: false });
    const carried = p.chance ? [{ key: p.chance.key, prompted: true, steered: p.steered, asked: true }] : [];
    return { state: { ...state, pause: null, carried }, effects };
  }

  // ── A FIRST MOVE on this board ─────────────────────────────────────────────
  const prompted = !!b?.prompted;
  const steered = !!b?.steered;
  // The coach CREATED this chance — your defend seat by a steer, either seat
  // by a plant: a find counts half (a miss counts in full).
  const plantedOf = (c: FocusChance): boolean => !!b?.planted && c.seat === b.planted;
  const halfOf = (c: FocusChance): boolean => (steered && c.seat === 'defend') || plantedOf(c);
  const verdicts: Array<{ chance: FocusChance; v: ChanceVerdict }> = (b?.chances ?? []).map((chance) => ({ chance, v: judgeChance(chance, m) }));
  const left = leftLoose(m) ?? walkedInto(m);
  if (left && !verdicts.some((x) => x.chance.key === left.key || (x.v === 'missed' && (x.chance.kind === 'save' || x.chance.kind === 'motif' || x.chance.kind === 'mate-threat')))) verdicts.push({ chance: left, v: 'missed' });
  const carried = verdicts.filter((x) => x.v === 'exempt').map((x) => ({ key: x.chance.key, prompted, steered: halfOf(x.chance), asked: b?.askedChance === x.chance.key }));
  // A miss on your side asks the next plant for the same pattern.
  let plant = s.plant;
  // The next plant poses the pattern you missed — a real motif only (a missed
  // free piece is the board's, never the game's practice).
  for (const x of verdicts) if (isMotifChance(x.chance) && x.v === 'missed') plant = { ...plant, need: x.chance.tag };
  // Every first-try miss the coach can set up again is owed to the next
  // game, yours and theirs alike (David 2026-11-09: their tactics you did not
  // stop carry too); a piece your own move left loose cannot be set up.
  for (const x of verdicts) if (x.v === 'missed' && PLANTABLE[x.chance.kind]) plant = { ...plant, owed: owedAfterMiss(plant.owed, { seat: x.chance.seat, tag: x.chance.tag }) };
  // A find answers an owed pattern only when it is the habit: the first try,
  // no question asked, and not a board you already missed it on (a move you
  // took back and played again saw the answer first) — in the same seat.
  for (const x of verdicts) {
    if (x.v !== 'found' || prompted) continue;
    if (s.missed.some((mc) => mc.seat === x.chance.seat && mc.tag === x.chance.tag && sameBoard(mc.fenBefore, m.fenBefore))) continue;
    plant = { ...plant, owed: plant.owed.filter((o) => o.seat !== x.chance.seat || (o.tag !== x.chance.tag && o.tag !== x.chance.setupTag)) };
  }
  // KEEP MISSING → MORE, EASIER CHANCES (`MISS_SPACING_PLIES`): a chance of
  // yours missed at its first try lengthens the streak; one found ends it.
  const yoursMissed = verdicts.some((x) => x.chance.seat === 'exploit' && x.v === 'missed');
  const yoursFound = verdicts.some((x) => x.chance.seat === 'exploit' && x.v === 'found');
  if (yoursMissed) plant = { ...plant, missStreak: plant.missStreak + 1 };
  else if (yoursFound) plant = { ...plant, missStreak: 0 };
  let tally = s.tally;
  let atRung = s.atRung;
  // ONE reward per move: the biggest find pays (two finds on one move are
  // one moment). A move with a miss pays nothing — its finds are recorded,
  // but the move is a miss, and a retry pays.
  const missed = verdicts.filter((x) => x.v === 'missed');
  const paid = missed.length > 0 ? null : verdicts.filter((x) => x.v === 'found').sort((a, c) => FIND_REWARD[c.chance.kind].rank - FIND_REWARD[a.chance.kind].rank)[0]?.chance ?? null;
  let found = s.found;
  for (const { chance, v } of verdicts) {
    if (v !== 'found') continue;
    found = { ...found, [chance.tag]: (found[chance.tag] ?? 0) + 1 };
    const chanceSteered = halfOf(chance);
    tally = withTally(tally, chance.seat, 'found', chanceSteered);
    atRung = withRung(atRung, chance, 'found', prompted, setup.rung);
    effects.push({ kind: 'record', chance, outcome: 'held', fen: m.fenBefore, san: m.san, prompted, steered: chanceSteered, takenBack: false });
    // A find is spoken only when it answers a question said out loud; every
    // other find is silent, and counted in the end line.
    const say = b?.askedChance === chance.key;
    if (say) effects.push({ kind: 'say', text: creditLine(chance, ply, m), line: 'credit' });
    effects.push({ kind: 'turn', row: row(state, chance, ply, v, say ? 'credit' : 'none', prompted, chanceSteered, plantedOf(chance), false, false, chance === paid ? FIND_REWARD[chance.kind].reward : null) });
  }
  if (paid) effects.push({ kind: 'reward', reward: FIND_REWARD[paid.kind].reward, square: toSquare(m.fenBefore, m.san), ply });
  state = { ...state, carried, tally, atRung, plant, found };
  if (missed.length > 0) {
    for (const { chance } of missed) {
      tally = withTally(tally, chance.seat, 'missed', halfOf(chance));
      atRung = withRung(atRung, chance, 'missed', prompted, setup.rung);
    }
    effects.push({ kind: 'reward', reward: null, square: null, ply });
    // THE TOP RUNGS PLAY ON: no pause, no clue — every miss recorded, the
    // coach punishes, and the recap shows it. So does a miss on a skill the
    // record holds GREEN (C2): no clue — the door explains the miss, and it
    // counts against the green.
    const leadMiss = missed.find((x) => x.chance.seat === 'exploit') ?? missed[0];
    if (!tier.pauses || chanceDial(setup, found, leadMiss.chance).dial === 'silent') {
      for (const { chance } of missed) {
        effects.push({ kind: 'record', chance, outcome: 'broken', fen: m.fenBefore, san: m.san, prompted, steered: halfOf(chance), takenBack: false });
        effects.push({ kind: 'turn', row: row(state, chance, ply, 'missed', 'none', prompted, halfOf(chance), plantedOf(chance), false, false, null) });
      }
      effects.push({ kind: 'reply', punish: true });
      return { state: { ...state, tally, atRung, missed: [...state.missed, ...missed.map((x) => missedOf(x.chance, ply, m.fenBefore))] }, effects };
    }
    // RUNGS 0–1: the miss the game leans on — yours first — is taught on the
    // spot; the rest are recorded.
    const lead = leadMiss;
    const others = missed.filter((x) => x !== lead);
    // The others wait with the pause: filed on Play on, judged again on a
    // retry — so the recap never lists a miss on a move that was taken back
    // and played right.
    for (const { chance } of others) {
      effects.push({ kind: 'turn', row: row(state, chance, ply, 'missed', 'none', prompted, halfOf(chance), plantedOf(chance), false, false, null) });
    }
    effects.push({ kind: 'say', text: clueLine(lead.chance, ply), line: 'clue' });
    effects.push({ kind: 'turn', row: row(state, lead.chance, ply, 'missed', 'clue', prompted, halfOf(lead.chance), plantedOf(lead.chance), true, false, null) });
    effects.push({ kind: 'hold', deciding: false });
    return {
      state: {
        ...state, tally, atRung,
        pause: {
          chance: lead.chance, fenBefore: m.fenBefore, ply, san: m.san, retries: 0, prompted, steered: halfOf(lead.chance), planted: plantedOf(lead.chance),
          others: others.map((x) => ({ chance: x.chance, steered: halfOf(x.chance), planted: plantedOf(x.chance) })),
        },
      },
      effects,
    };
  }
  // ── The one exception: an off-focus move that decides the game (rungs 0–1) ──
  if (tier.pauses && !s.decidingUsed) {
    const d = decidingBlunder(m);
    if (d) {
      effects.push({ kind: 'say', text: DECIDING_LINE, line: 'deciding' });
      effects.push({ kind: 'hold', deciding: true });
      return { state: { ...state, decidingUsed: true, pause: { chance: null, fenBefore: m.fenBefore, ply, san: m.san, retries: 0, prompted, steered: false, planted: false } }, effects };
    }
  }
  // ── THE CASTLING WATCH, LOOKING AHEAD: the board wanted castling by a pawn
  // over everything else its read lists, and the move skipped it — STOP now,
  // and the rewind is this one move. A hold names its numbers. ───────────────
  const ahead = b ? castleLookAhead(m) : null;
  const side = (): CastleSide => castleWhatIf(m.fenAfter, m.student)?.side ?? 'k';
  if (b && ahead?.verdict === 'urgent') {
    // The rewind is this one move, by the one rewind rule: never to a board
    // where castling is itself lost (prod 2026-10-23: castling −508, Kd1 −694).
    const here = rewindTarget([{ ply, fen: b.fen, prevFen: b.prevFen, beforeTheirMove: b.beforeTheirMove, lines: m.lines ?? b.lines }], m.student);
    const drop = Math.max(0, ahead.castleCp - ahead.realCp);
    return castleStop(state, { fenBefore: m.fenBefore, san: m.san, ply, realCp: ahead.realCp },
      { ply, verdict: 'stop', side: side(), bestCp: ahead.castleCp, realCp: ahead.realCp, whatIfCp: null, drop, gain: null, losing: false, attack: false, rewindPly: null, rewindMoves: null, why: 'urgent' }, here);
  }
  if (ahead) effects.push({ kind: 'castle-row', row: { ply, verdict: 'ahead-quiet', side: side(), bestCp: ahead.castleCp, realCp: ahead.realCp, whatIfCp: null, drop: ahead.castleCp - ahead.nextCp, gain: null, losing: false, attack: false, rewindPly: null, rewindMoves: null, why: ahead.verdict } });
  // ── THE BACKSTOP: a costly move with the king uncastled is held while the
  // page reads the castled what-if (`castle-read` decides). ──────────────────
  const probe = b ? castleProbe(m) : null;
  if (probe) {
    effects.push({ kind: 'probe', probe });
    return { state: { ...state, castle: { ...state.castle, probe: { fenBefore: m.fenBefore, san: m.san, ply, student: m.student, probe } } }, effects };
  }
  return b ? goOn(state, m, ply, effects, m.lines ?? b.lines) : { state, effects: [...effects, { kind: 'reply', punish: false }] };
}

/** THE PHASE'S OWN JUDGE (`focusRotation`): the opening's develop rule; in
 *  the middlegame the attack on the king; in the endgame its technique. */
function judgePhase(s: FocusRunState, m: FocusMove): { verdicts: SkillVerdict[]; state: Partial<FocusRunState> } {
  const lines = m.lines ?? (s.board && sameBoard(s.board.fen, m.fenBefore) ? s.board.lines : null);
  if (s.phase === 'opening') {
    const r = judgeOpeningMove(m.fenBefore, m.san, s.opening, lines);
    return { verdicts: r.verdicts, state: { opening: r.state } };
  }
  if (s.phase === 'endgame') return { verdicts: judgeEndgameMove(m.fenBefore, m.san, lines), state: {} };
  if (s.phase === 'middlegame') return { verdicts: judgeKingAttackMove(m.fenBefore, m.san, lines), state: {} };
  return { verdicts: [], state: {} };
}

/**
 * ONE FOCUS PER PHASE, on the student's move: the phase's judge scores it
 * (every verdict reaches the record, held and missed), a miss of the skill the
 * phase teaches this game is said in its fixed words — once a move, never on
 * top of a line already said about it, never on a skill the record holds
 * green — and the ONE phase detector moves the game on. A retry after Try
 * again is the same decision and is not scored twice.
 */
function withPhaseFocus(before: FocusRunState, step: FocusStep, m: FocusMove): FocusStep {
  const setup = before.setup;
  if (!setup || (before.pause && before.pause.retries === 1)) return step;
  const judged = judgePhase(before, m);
  const pick = setup.phases[before.phase];
  const effects = [...step.effects];
  let said = effects.some((e) => e.kind === 'say');
  const steered = !!before.board && sameBoard(before.board.fen, m.fenBefore) && (before.board.steered || before.board.planted !== null);
  const sayAt = effects.findIndex((e) => e.kind === 'reply' || e.kind === 'hold' || e.kind === 'probe');
  const added: FocusEffect[] = [];
  for (const v of judged.verdicts) {
    const speak = !said && v.outcome === 'broken' && !!v.line && v.tag === pick.skill && setup.tagStates[v.tag] !== 'green';
    if (speak && v.line) { added.push({ kind: 'say', text: v.line, line: 'phase-miss' }); said = true; }
    added.push({ kind: 'record-skill', tag: v.tag, outcome: v.outcome, fen: m.fenBefore, san: m.san, steered, phase: before.phase, spoke: speak });
  }
  effects.splice(sayAt >= 0 ? sayAt : effects.length, 0, ...added);
  // The phase the move leaves the game in (the student's move is what the
  // detector reads, the board after it).
  const flags = { ...before.phaseFlags };
  const ply = before.board && sameBoard(before.board.fen, m.fenBefore) ? before.board.ply : 0;
  detectPhaseTransition({ fen: m.fenAfter, san: m.san, moveNumber: ply, isCoachMove: false }, flags, m.student === 'w' ? 'white' : 'black');
  const phase: MissionPhase = flags.middlegameToEndgameFired ? 'endgame' : flags.openingToMiddlegameFired ? 'middlegame' : before.phase;
  const state: FocusRunState = { ...step.state, ...judged.state, phaseFlags: flags, phase };
  return { state: added.some((e) => e.kind === 'say') ? { ...state, spoke: true } : state, effects };
}

function row(s: FocusRunState, chance: FocusChance, ply: number, outcome: ChanceVerdict, spoke: FocusTurnRow['spoke'], prompted: boolean, steered: boolean, planted: boolean, held: boolean, retry: boolean, reward: RewardKind | null): FocusTurnRow {
  return { ply, focus: s.setup?.focus ?? 'tactics', seat: chance.seat, kind: chance.kind, tag: chance.tag, level: levelOfTag(chance.tag), outcome, spoke, prompted, steered, planted, difficulty: chance.difficulty, rung: s.setup?.rung ?? 0, held, retry, reward };
}

/** Whether the coach may plant a chance on the move before board `ply` (the
 *  ply the user's next move will be), and what pattern (`focusPlant`). `fen`
 *  is the board the coach moves from. Never while the board waits on a
 *  decision, never outside a focus game. */
export function focusPlantAsk(s: FocusRunState, ply: number, fen: string): FocusPlantAsk | null {
  if (!s.setup || s.pause || s.castle.probe) return null;
  const mg = s.setup.phases.middlegame;
  return plantAsk(s.plant, { rung: s.setup.rung, posed: s.tally.exploit.posed, targetPly: s.setup.targetPly, pick: mg.focus === 'tactics' ? mg.skill : null }, ply, fen);
}

/** THE ATTACK PLANT (`attackPlant`): may the coach, on the move before board
 *  `ply`, play a slip that opens its own king to the student's attack? Only in
 *  a middlegame whose focus is the attack, until one has been on the board,
 *  never while the board waits, never on a move the tactics plant asks for
 *  (the game's motif comes first), and spaced like every plant. */
export function focusAttackAsk(s: FocusRunState, ply: number, fen: string): boolean {
  if (!s.setup || s.pause || s.castle.probe || s.attackShown) return false;
  if (s.phase !== 'middlegame' || s.setup.phases.middlegame.focus !== 'attack-king') return false;
  if (s.plant.lastPly !== null && ply - s.plant.lastPly < PLANT_SPACING_PLIES) return false;
  return focusPlantAsk(s, ply, fen) === null;
}

/** The runner reads the user's moves now (a focus game is on). */
export function focusOwnsGame(s: FocusRunState): boolean {
  return s.setup !== null;
}
