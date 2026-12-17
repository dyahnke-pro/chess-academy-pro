// coachDecider — THE ONE DECIDING COMPUTER (David 2026-09-16: "I want one
// unified deciding computer. Merge them if possible").
//
// Everything the coach says passes through exactly one decision, made here, in
// code (G0 — the LLM decides nothing, it only phrases what this returns).
//
// WHAT WAS MERGED. The decision used to be spread across three modules that no
// caller composed the same way twice:
//   • `narrationImportance.computeImportance` — does this MOMENT earn voice.
//   • the NEED score (N2)                     — does THIS STUDENT need it here.
//   • `factSelector.selectFacts`              — which FACTS at that moment speak.
// plus `reviewFacetRank` for the order. Three doors meant three places for a
// surface to disagree with another surface about the same board, and it is why
// `factSelector` reached review and nothing else.
//
// They are now ONE call with one result. The maths still lives in those modules
// — they are separately tested and this composes them rather than copying them
// (the CLAUDE.md rule: never add a second criticality). What changes is that
// there is a single entry point, so a new surface cannot invent its own
// composition, and so a change to the decision reaches every surface at once.
//
// THE ORDER OF THE DECISION, and why it is this order:
//   1. IMPORTANCE — is this moment worth anything at all? (band-free bars,
//      contested-gated; a swing inside a decided game is not a moment.)
//   2. NEED — does this student need it? A line they have played correctly five
//      times is silent even when the position is interesting.
//   3. SUBSUME — collapse the facts that are one claim about one geometry.
//   4. FLOOR — sweep what is not worth saying at this moment.
//   5. ORDER — most-important-first, with the student's weaknesses raised.
// Steps 1–2 decide WHETHER, 3–5 decide WHAT. Silence at any step is a computed
// verdict with a reason attached — never an absence.
import { mirrorKeyOn, mirrorKeyedText, mirrorOrderWithin } from './mirrorKey';
import { inHisVoice } from './hisVoice';
import { boardVeto, isMateKind, type BoardState } from './boardState';
import { computeImportance, type ImportanceSignals, type ImportanceTier, type ImportanceVerdict } from './narrationImportance';
import { selectFacts, supportedFacts, barForTier, type QuietFact } from './factSelector';
import { buildPicture, isDetailOf } from './positionPicture';
import { type FadeLevel, type FadeLevels } from './fadeText';
import { shortenLevel, withLayers } from './recordShortening';
import { factValue, FACT_ROLE, FACT_LAYER, FACT_PROOF, type FactKind, type FacetRole } from './reviewFacetRank';
import type { CoachFact } from './coachFact';
import { THOUGHT_ORDER } from './thoughtComposer';
import { isProof, type Proof } from './proof';
import { layerBonus, type LayerStandings } from './teachingLayers';
import { stakeBar, isStaked } from './factStakes';
import { causeEffect } from './factRelations';
import { methodBeatRead, HABIT_KIND, type MethodSignals, type HabitNeed, type HabitStanding, type MethodHabit } from './methodBeat';
import type { MisconceptionTagId } from '../data/misconceptionTags';
import { habitForTag, TAG_STEP } from './thinkingSteps';
import type { WeaknessSignal } from './weaknessSignal';
import { emitCoachDecision, type LearnTurnTag } from './coachDecisionEvents';
import { emitEverything, everythingListening } from './everythingEvents';
import type { MoveAdviceVerdict } from './nextMoveAdvice';
import { NO_BOOST, type StudentBoost } from './studentMomentBoost';
import { decideTurn, VERDICT_TURN_CP, type LaneFact, type LearnLane, type TurnDecision } from './learnTurnDoor';
import { Chess } from 'chess.js';
import { threatStakes } from './threatProof';
// The Learn turn's vocabulary travels through the door, so a surface imports
// ONE deciding module (one coach P1).
export { buildVoicePackage, DANGER_LANES, describeTurnDecision, describeVoicePackage, keptLines, markableSquares, spokenSentenceKeys, STORY_LANE, DNA_BEAT, VERDICT_TURN_CP } from './learnTurnDoor';
export type { FactStakes, LaneFact, LearnFactParts, LearnLane, SpokenLine, TurnDecision, VoicePackage, VoiceFactKind } from './learnTurnDoor';
// The phase report's wave of a turn — the same door, one call per report.
export { decidePhaseWave } from './learnTurnDoor';
// THE ONE MAKER of a Learn fact, called where the fact is made (P1-6e).
export { learnFact } from './learnTurnDoor';
// ONE COACH IN LEARN: the shared fact set for the turn's two moves, as Learn
// facts on the `thought` lane (`learnSharedFacts`), through this one door.
export { learnThoughtTurn, type LearnTurnMove } from './learnSharedFacts';
export type { LiveTurn } from './learnTurnDoor';
// A fact's role (teach / describe) — surfaces read it through this door, never reviewFacetRank directly.
export { FACT_ROLE } from './reviewFacetRank';
// A claim's key is the door's vocabulary — surfaces attach it through the door.
export { looseClaim, nextLooseSpells, plyOfFen } from './conceptKey';
export type { LooseSpells } from './conceptKey';
export type { FacetRole } from './reviewFacetRank';
export type { ChanceHold, VoiceOwner } from './learnTurnDoor';
export type { LearnDecision } from './coachDecisionEvents';
// The student's error bar (David 2026-11-18) — the surface reads it through the door.
export { learnErrorBarCp } from './slipDetector';
// The shown answer's one wording (answerShown) — surfaces reach it through the door.
export { answerShown } from './discussionPractice';
// The one live price of a played move — surfaces reach it through the door.
export { liveMovePrice } from './playedMoveGrade';

/** HOW A SURFACE LISTENS — and it is not cosmetic, it decides what silence MEANS.
 *
 *  • 'walk'      — review / Watch: the coach is narrating a sequence the student
 *                  asked to be walked through. Every ply is a beat. Importance
 *                  RANKS the moment and sets the floor; it must NOT decide
 *                  whether the ply speaks, because the student came for the walk.
 *  • 'interrupt' — Play / live boards: silence is the default and the coach has
 *                  to EARN the interruption, so importance gates.
 *
 *  This distinction was learned the hard way, twice in one night. Applying the
 *  live-surface gate to review cut a 46-ply walk to SIX narrated plies, and
 *  every unit test stayed green — only reading the narration caught it. A
 *  surface must declare its posture; there is no safe default.
 *  • 'asked'     — the student ASKED a question about this board (chat, one
 *                  coach 2026-10-09). The question earned the read: it always
 *                  speaks and the student's need never vetoes it. Chat selects
 *                  the facts that answer the question from the full read. */
export type SurfacePosture = 'walk' | 'interrupt' | 'asked';

/** THE ONE DOOR (one coach P1, 2026-10-07). Every surface asks `coachTurn`;
 *  the request's posture picks the rule. Learn's free play is a posture of
 *  this door, not a second decider: its turn ranking (danger first, stakes,
 *  the turn grammar) runs here and answers the same proof ledger.
 *  `Record` over the postures, so a new one fails to compile until someone
 *  says which rule decides it. */
type DoorPosture = SurfacePosture | 'learn';
interface MomentRequest {
  posture: SurfacePosture;
  signals: ImportanceSignals;
  student: StudentContext;
  bundle: FactBundle;
  method?: MethodContext;
}
interface LearnTurnRequest {
  posture: 'learn';
  facts: readonly LaneFact[];
  alreadySaid?: string;
  priorKeys?: ReadonlySet<string>;
  priorLead?: { lane: LearnLane; squares: readonly string[] } | null;
  green?: import('./learnTurnDoor').FadeLevels | null;
  beginner?: boolean;
  /** REQUIRED: which turn this is (the student move's waves, or a phase
   *  line), so the door's row says whether a student move got its reason. */
  turn: LearnTurnTag;
  /** REQUIRED: this turn's holds, shared by its waves (`decideTurn`), so a
   *  claim one wave held no later wave of the turn speaks. */
  turnHolds: Set<string>;
  /** REQUIRED: who owns the voice of this turn (`VoiceOwner` — a Campaign
   *  mission, a Learn focus, or the classic Learn's open door). */
  owner: import('./learnTurnDoor').VoiceOwner;
  /** REQUIRED: the student's own chance on the board they move on next, in a
   *  Learn focus game (`ChanceHold`) — what points at it waits until they have
   *  moved. Null with no focus, or no such chance. */
  chance: import('./learnTurnDoor').ChanceHold | null;
  /** REQUIRED: the boards the turn may talk about (`TurnBoards`) — a fact on
   *  a board that is gone is never said. */
  boards: import('./learnTurnDoor').TurnBoards;
}
type DoorRequest = MomentRequest | LearnTurnRequest;
const DOOR_RULE: Record<DoorPosture, 'moment' | 'learn-turn'> = { walk: 'moment', interrupt: 'moment', asked: 'moment', learn: 'learn-turn' };
export function coachTurn(req: LearnTurnRequest): TurnDecision;
export function coachTurn(req: MomentRequest): CoachDecision;
export function coachTurn(req: DoorRequest): TurnDecision | CoachDecision {
  if (DOOR_RULE[req.posture] === 'learn-turn' && req.posture === 'learn') {
    return decideTurn(req.facts, req.alreadySaid, req.priorKeys, req.priorLead, req.green, req.beginner ?? false, req.turn, req.turnHolds, req.owner, req.chance, req.boards);
  }
  const m = req as MomentRequest;
  return decide(m.signals, m.student, m.bundle, m.posture, m.method);
}

/** What this student brings to the board. */
interface StudentContext {
  /** STRENGTH, never volume (B6): the door does not read this for WHETHER a
   *  moment speaks — the bars are band-free. Carried for the depth-scaled
   *  computers a surface composes around the decision. */
  rating: number;
  /** The weakness spine — raises facts about the holes they keep falling in. */
  weaknesses: readonly WeaknessSignal[];
  /** The N2 need verdict for THIS ply, when the surface computed one. Absent
   *  means "no need data" — which is NOT the same as "no need": a cold student
   *  must never meet a mute coach, so absent reads as speak.
   *
   *  🚨 REQUIRED, and `null` is a real answer. See `momentBoost`. */
  need: { speak: boolean } | null;
  /** Whether this moment earned naming the student's NEXT move (the weighing,
   *  "the move is X", the but-turn), and which arm earned it — `nextMoveAdvice`.
   *  REQUIRED; `null` = not a live next-move question (review is retrospective,
   *  and the opponent's ply names no move of the student's). Emitted on the
   *  decision row so an audit can see which reason carried it. */
  moveAdvice: MoveAdviceVerdict | null;
  /** HOW MUCH THIS STUDENT'S OWN HISTORY RAISES THIS MOMENT — `boostFor(match)`
   *  for the best-matching fact here, computed by the SURFACE with the existing
   *  fine-grained join (`matchTacticPattern(conceptId) ?? matchClauseKind(kind)`).
   *
   *  It arrives pre-matched because the fine-grained join reads what only the
   *  surface still holds — a clause's concept id, a tactic's motif — and the
   *  door's facts carry their kind alone. The match belongs where the
   *  structured reads are; only its RESULT travels. (The first design had the
   *  decider do its own
   *  `Record<ImportanceTier, cluster>` lookup — a fourth, coarser join beside
   *  three existing ones, on a lossy key. See narrationImportance.)
   *
   *  `NO_BOOST` = no data / a hole the lifecycle marks `fixed`. `rank` is
   *  RAISE-ONLY; `opens` (a recurring RED hole) may open a quiet contested
   *  moment — see `studentMomentBoost` (B2).
   *
   * 🚨 REQUIRED, and this is the third field in this codebase made required for
   * the same reason. Both student terms were optional, and review simply never
   * passed `momentBoost` — so on the surface where diagnosis happens, a
   * student's own recorded holes could ORDER facts and could not raise a single
   * moment. Nothing failed; the field was absent, the default was 0, and the
   * student model was silently not consulted by the computer that decides what
   * is worth saying.
   *
   * That is the same defect shape as `NeedPlyInput.clauseKind` (the live lane
   * never passed it, killing the largest term in the need score) and
   * `posedTags` (pre-filtered by a guard that belonged to the other consumer).
   * Three instances, all found by hand, all invisible to every prod audit.
   * An optional student term is a lane's licence to forget the student, so the
   * door no longer offers one: a caller must ANSWER, even if the answer is
   * `NO_BOOST`.
   */
  momentBoost: StudentBoost;
  /** WHERE THIS STUDENT STANDS IN EACH TEACHING LAYER (WO-LAYERS-01) —
   *  `layerStandings(weaknesses, capabilities)`, from their own record. The
   *  door teaches the layers bottom-up, raises a RED layer, and in a layer
   *  they have PROVEN shortens the teaching and quiets the descriptions
   *  unless the stakes are big (2026-10-17). REQUIRED for the same reason
   *  `momentBoost` is: an optional student term is a lane's licence to forget
   *  the student. `ALL_GREY` is a real answer (a fresh install). */
  layers: LayerStandings;
  /** THE FADE per skill, from the same record (`fadeLevelsFrom`). REQUIRED,
   *  like `layers`: an empty map is a real answer (nothing proven yet). */
  fade: FadeLevels;
}

/** Below this value a fact in a GREEN layer goes quiet — they have proven the
 *  layer, so the routine instance teaches them nothing (Naroditsky to a 2200:
 *  "Black defends with the bishop to d7", and nothing more). At or above it —
 *  a pawn and a half at stake, landing now — the board speaks regardless: a
 *  hung queen is not a lesson a strong player has outgrown. */
export const GREEN_QUIET_BELOW = stakeBar(1.5);

/** A FACT AT THE DECIDING DOOR — the one fact shape (`coachFact`), of a kind
 *  the door's tables answer (role, layer, proof, tie order: `FactKind`). The
 *  lesson composer's own kinds join those tables when a lesson fact first
 *  reaches this door. */
export type DoorFact = CoachFact & { kind: FactKind };

/** The facts a surface computed at this moment — OBJECTS, each carrying the
 *  records its computer coupled to it at emission (WO-STORY-MATRIX-01 P1-5):
 *  its squares, what it is worth (`stakes`), its proof, what it claims beyond
 *  its squares, whose it is (`seat`), the skill it teaches, the student's hole
 *  on it. They used to travel as sentences beside eight maps keyed by the
 *  sentence — so a fact reworded on its way here arrived with none of them,
 *  and two facts in the same words shared one record. */
interface FactBundle {
  facts: readonly DoorFact[];
  /** THE BOARD THE FACTS ARE ABOUT — required, so no surface can forget it
   *  (David 2026-09-25: "Root cause fixes this time"). A standing claim on a
   *  board in flux, and anything beside a mate but the mate, never speak.
   *  `CALM_BOARD` is an explicit answer, not a default. */
  board: BoardState;
  /** SENTENCES THIS SURFACE HAS ALREADY SPOKEN — see `selectFacts`. A standing
   *  fact is true for as long as its geometry stands, so it re-earns its place
   *  on every ply and the student hears it again and again. The surface decides
   *  what is eligible; the door enforces it. */
  alreadySaid?: ReadonlySet<string>;
}

/** What the student should have DONE differently in their head. Optional: a
 *  surface that cannot supply these simply gets no method beat. */
type MethodContext = Omit<MethodSignals, 'tier' | 'coveredHabits'> & {
  ply?: number;
  /** A fact the caller handed in that teaches a habit (keyed by the exact fact
   *  string — identity, never a read of its prose). When that fact speaks, the
   *  habit's method line stays quiet. */
  habitByFact?: ReadonlyMap<string, MethodHabit>;
};

/** Step 1 of the door, on its own.
 *
 *  A COMPOSER needs the moment's verdict BEFORE it has facts to hand over — the
 *  tier picks which clause it writes, and an expensive probe is only worth
 *  running on a moment that earned it. Without this such a surface has to call
 *  `computeImportance` itself, which is how it ends up composing its own
 *  decision out of the three modules and drifting from every other surface.
 *
 *  This is NOT a second door: it is the first step of the same one, and
 *  `decide` runs it internally. A surface may read the verdict; only `decide`
 *  decides. */
interface MomentVerdict {
  importance: ImportanceVerdict;
  /** Does this moment speak at all, given the surface's posture? On a `'walk'`
   *  it always does — the student asked for the sequence. */
  speaks: boolean;
}

export function judgeMoment(
  signals: ImportanceSignals,
  posture: SurfacePosture,
  /** The student term — see `StudentContext.momentBoost`. A bare number is the
   *  raise-only form, for the leaf tests; a surface hands a `StudentBoost`. */
  momentBoost: number | StudentBoost = NO_BOOST,
): MomentVerdict {
  const importance = computeImportance(signals, momentBoost);
  return { importance, speaks: posture !== 'interrupt' || importance.speak };
}

interface CoachDecision {
  /** Does this moment speak at all? */
  speak: boolean;
  /** Why it does or does not — the observability trail. */
  /** `empty`: the moment cleared both gates but its caller handed no facts —
   *  nothing was dropped, so it must not read as `unsupported` (walk 6, D1). */
  /** `board`: every fact was one the board forbids here (`boardState`) — a
   *  recapture pending or a mate on the board. */
  reason: 'importance' | 'need' | 'unsupported' | 'said-already' | 'empty' | 'proven' | 'board' | 'spoken';
  tier: ImportanceTier;
  /** Moment-level weight, for ordering moments against each other. */
  rank: number;
  /** The facts that speak, most-important-first. Empty when `speak` is false. */
  spoken: string[];
  /** The method beat among them, closing the turn — the habit that finds this
   *  next time — or null when none was earned. */
  method: string | null;
  /** Every fact that did not, and why. */
  quiet: QuietFact[];
  /** Spoken facts said SHORTER because the student has shown the skill
   *  (`fadeText`, one rule with Learn): the surface trims at render time, so
   *  every map keyed by the fact's text still finds it. */
  faded: ReadonlyMap<string, FadeLevel>;
  /** THE TEACH METER (WO-TEACH-02 S0): does a TEACHING fact speak here, or
   *  only descriptions? A spoken ply with `teaches: false` is the coach
   *  narrating a move instead of teaching one — the thing the target
   *  (Naroditsky) never does. Required, so every construction answers it. */
  teaches: boolean;
  /** The proof of every fact that SPOKE, keyed by the fact's id (never its
   *  words) — Why reads it from here, never re-derives it. */
  proofOf: ReadonlyMap<string, Proof>;
  /** Conclusions that spoke WITHOUT a proof — the measured backlog. */
  unproven: number;
  /** Their kinds, so the backlog names the producers that owe a proof. */
  unprovenKinds: string[];
}

/**
 * THE decision. One call, one answer, every surface.
 *
 * @param signals the moment's grounded signals (engine/board, already computed)
 * @param student who is being taught
 * @param bundle  the candidate facts + their coupled geometry
 */
/** Emit the decision so the WEIGHTING is observable, not just its prose.
 *  Every return path of `decide()` goes through here — a path that returns
 *  without emitting is a decision nobody can audit, which is the whole reason
 *  this exists (David 2026-09-20: "I want audit tools on all algo based
 *  builds"). Gate: `coachDecisionEmits.test.ts`. */
/** What the spoken facts carry as proof, and how many conclusions carried none. */
function proofLedger(spoken: readonly DoorFact[]): Pick<CoachDecision, 'proofOf' | 'unproven' | 'unprovenKinds'> {
  const proofOf = new Map<string, Proof>();
  let unproven = 0;
  const unprovenKinds: string[] = [];
  for (const f of spoken) {
    if (isProof(f.proof)) { proofOf.set(f.id, f.proof); continue; }
    if (FACT_PROOF[f.kind] === 'proven') { unproven += 1; unprovenKinds.push(f.kind); }
  }
  return { proofOf, unproven, unprovenKinds };
}

function emit(
  posture: SurfacePosture,
  d: CoachDecision,
  student: StudentContext,
  /** The kind of the method beat that closed the turn (`HABIT_KIND`), or
   *  null when none spoke. */
  methodKind: (typeof HABIT_KIND)[MethodHabit] | null,
  /** Every fact the surface handed in, and the one that leads what spoke —
   *  read for the staked counts. */
  facts: readonly DoorFact[],
  lead: DoorFact | null,
  /** The facts that SPOKE, as objects: what the record reads, never the
   *  spoken words matched back (CLAUDE.md rule 3: decide on data). */
  said: readonly DoorFact[] = [],
): CoachDecision {
  // HOW EACH FACT AFTER THE LEAD IS JOINED TO IT (P1-11, measured — the door
  // still keeps a description by its squares): cause → effect (the lead's
  // line changes a relation it stands on), a shared square, or nothing.
  const leadSpoken = d.spoken.length > 0 ? lead : null;
  const after = leadSpoken ? facts.filter((f) => f !== leadSpoken && said.includes(f)) : [];
  const linkOf = (f: DoorFact): 'cause-effect' | 'square' | 'none' =>
    (leadSpoken && causeEffect(leadSpoken, f) ? 'cause-effect' : leadSpoken && f.squares.some((s) => leadSpoken.squares.includes(s)) ? 'square' : 'none');
  emitCoachDecision({
    posture,
    tier: d.tier,
    rank: d.rank,
    speak: d.speak,
    reason: d.reason,
    teaches: d.teaches,
    needSpeak: student.need?.speak ?? null,
    moveAdvice: student.moveAdvice ? (student.moveAdvice.reason ?? 'none') : null,
    spokenCount: d.spoken.length,
    quietCount: d.quiet.length,
    // THE ONE SHORTENER, logged: facts said shorter for this student's
    // record (silenced ones count under quietBy.proven).
    shortenedCount: d.faded.size,
    quietBy: d.quiet.reduce<Record<string, number>>((acc, q) => {
      acc[q.why] = (acc[q.why] ?? 0) + 1;
      return acc;
    }, {}),
    subsumed: d.quiet
      .filter((q) => q.why === 'subsumed' && q.by)
      .map((q) => [q.text.slice(0, 80), (q.by ?? '').slice(0, 80)] as [string, string]),
    method: methodKind !== null,
    stakedCount: facts.filter((f) => isStaked(f.stakes)).length,
    unproven: d.unproven,
    unprovenKinds: d.unprovenKinds,
    leadStaked: d.spoken.length > 0 ? isStaked(lead?.stakes) : null,
    supportLinks: after.reduce((acc, f) => { acc[linkOf(f)] += 1; return acc; }, { 'cause-effect': 0, square: 0, none: 0 }),
  });
  // EVERYTHING THE MOMENT WEIGHED (the owner's drawer, `everythingEvents`):
  // every fact handed in, by its computer, said or quiet and why.
  if (everythingListening()) {
    const quietWhy = new Map(d.quiet.map((q) => [q.text, q.by ? `${q.why} by "${q.by}"` : q.why]));
    emitEverything({
      surface: posture,
      door: 'moment',
      lines: [
        ...facts.filter((f) => f.text.trim()).map((f) => {
          const spokeIt = said.includes(f);
          return { computer: f.computer, kind: f.kind, text: f.text, said: spokeIt, why: spokeIt ? null : (quietWhy.get(f.text) ?? d.reason), fen: f.fen };
        }),
        ...(d.method ? [{ computer: 'methodBeat', kind: methodKind ?? 'method', text: d.method, said: true, why: null }] : []),
      ],
    });
  }
  return d;
}

/** Every kind a habit is said under (`HABIT_KIND`): a habit's standing is its
 *  own, read by the method beat, never the layer's. */
const HABIT_KINDS: ReadonlySet<string> = new Set<string>(Object.values(HABIT_KIND));

/** The tiers the student's need may NOT veto — see step 2 of `decide`. A
 *  `Record` over the whole union, so a new tier fails to compile until someone
 *  decides whether it is a lesson (need-gated) or the board (not). */
const NEED_MAY_VETO: Record<ImportanceTier, boolean> = {
  mate: false,
  'only-move': false,
  blunder: false,
  'must-defend': false,
  critical: true,
  swing: true,
  teaching: true,
  convert: true,
  none: true,
};
const SPEAKS_ON_IMPORTANCE: ReadonlySet<ImportanceTier> = new Set(
  (Object.keys(NEED_MAY_VETO) as ImportanceTier[]).filter((t) => !NEED_MAY_VETO[t]),
);

export function decide(
  signals: ImportanceSignals,
  student: StudentContext,
  bundle: FactBundle,
  posture: SurfacePosture,
  /** When supplied, the decider also decides whether to teach the METHOD here —
   *  the habit that would have found the move. It lives in THIS computer, not
   *  at a call site, because it is a teaching decision and it needs the tier
   *  this function computes (David 2026-09-16: how to think IS the teaching). */
  method?: MethodContext,
): CoachDecision {
  const { importance, speaks } = judgeMoment(signals, posture, student.momentBoost ?? NO_BOOST);
  const base = { tier: importance.tier, rank: importance.rank, faded: new Map<string, FadeLevel>() as ReadonlyMap<string, FadeLevel>, method: null };

  // 0 — THE MIRROR KEY (`mirrorKey.ts`, David 2026-12-15: "Only the ideas he said get spoken by our
  // coach"): on a mirrored video the key is the decider. His keyed sentences speak, in his order;
  // every other fact is held as not-his-idea, and no other rule (importance, need, say-once, the
  // method beat) adds or removes one. With no key loaded this step does nothing.
  if (mirrorKeyOn()) {
    // A facet that carries a keyed sentence among others ("The plan from here is …" with the plan
    // step he says inside it) says its keyed sentences only, as the composer does (`mirrorKeyedText`).
    const keyedOnly = bundle.facts.map((f) => { const k = mirrorKeyedText(f.text); return k && k.text !== f.text ? { ...f, text: k.text } : f; });
    const his = keyedOnly.filter((f) => mirrorOrderWithin(f.text) !== null)
      .sort((a, b) => (mirrorOrderWithin(a.text) ?? 0) - (mirrorOrderWithin(b.text) ?? 0));
    const quiet = keyedOnly.filter((f) => !his.includes(f) && f.text.trim()).map((f) => ({ text: f.text, why: 'not-his-idea' as const }));
    if (his.length === 0) return emit(posture, { ...base, speak: false, reason: 'empty', teaches: false, spoken: [], ...proofLedger([]), quiet }, student, null, keyedOnly, null);
    return emit(posture, { ...base, speak: true, reason: 'spoken', teaches: true, spoken: his.map((f) => f.text), quiet, ...proofLedger(his) }, student, null, keyedOnly, his[0] ?? null, his);
  }

  // 1 — THE MOMENT, but ONLY where silence is the default. On a 'walk' the
  // student asked for the sequence, so an unimportant moment is a QUIETER beat,
  // never a missing one.
  // Every fact goes quiet under the GATE's own name (B9, 2026-09-22): the
  // emitted `quietBy` used to file both closes as `'below-bar'`, so the row
  // could name the gate in `reason` and then contradict itself per fact.
  if (!speaks) {
    return emit(posture, { ...base, speak: false, reason: 'importance', teaches: false, spoken: [], ...proofLedger([]), quiet: bundle.facts.map((f) => ({ text: f.text, why: 'importance' as const })) }, student, null, bundle.facts, null);
  }
  // 2 — THE STUDENT. Absent need data reads as speak: a fresh install must meet
  // a teaching coach, not a mute one (the cold-start rule).
  //
  // 🚨 THE VETO IS TIER-AWARE (B5, 2026-09-22). `needScore`'s own contract has
  // said since N2 that need "gates the quiet per-ply teaching beat only; a
  // swing / must-defend / mate speaks on its own importance regardless of
  // need" — and this door never honoured it: a hanging piece on a line the
  // student had played right five times was silenced by their familiarity
  // with the LINE, which says nothing about the PIECE. Need answers "does this
  // student need the lesson here"; a forced mate, an only-move, a blunder and
  // a live hang are not lessons, they are the board — they speak on the
  // moment. The teaching / critical / swing / convert / none tiers stay
  // need-gated, which is where a familiar line SHOULD go quiet.
  if (posture !== 'asked' && student.need && !student.need.speak && !SPEAKS_ON_IMPORTANCE.has(importance.tier)) {
    return emit(posture, { ...base, speak: false, reason: 'need', teaches: false, spoken: [], ...proofLedger([]), quiet: bundle.facts.map((f) => ({ text: f.text, why: 'need' as const })) }, student, null, bundle.facts, null);
  }
  // 3 + 4 — WHICH FACTS. Subsumption collapses one-claim duplicates; the floor
  // sweeps trivia. The floor may never mute a ply — that was step 2's job and
  // it has already run (see `factSelector`'s BAR_BY_TIER note).
  // THE VALUE OF EVERY FACT — stakes, discounted by distance, plus the
  // student's hole on it. One number drives subsumption, the floor and the
  // order, on every surface. Kept by the fact's id: every record the door
  // reads rides on the fact itself (WO-STORY-MATRIX-01 P1-5).
  const value = new Map<string, number>();
  for (const f of bundle.facts) {
    value.set(f.id, factValue(f.kind, f.stakes, student.weaknesses, f.hole) + layerBonus(FACT_LAYER[f.kind], student.layers));
  }
  const valueOf = (f: DoorFact): number => value.get(f.id) ?? 0;
  // 2b — THE LAYERS (WO-LAYERS-01). A fact in a layer this student has PROVEN
  // goes quiet unless the stakes are big. The method beat is exempt: whether a
  // habit is still owed is the habit's own standing, read below.
  const provenQuiet: QuietFact[] = [];
  const faded = new Map<DoorFact, FadeLevel>();
  // The one shortener's levels: the student's skills and layers together.
  const levels = withLayers(student.fade, student.layers);
  // The squares the mate's own teaching facts name — what a fact must touch to
  // be part of the mate's story beside it.
  const mateSquares = bundle.board.mateOnBoard
    ? new Set(bundle.facts.filter((f) => isMateKind(f.kind) && FACT_ROLE[f.kind] === 'teach').flatMap((f) => [...(f.squares ?? []), ...mateLineSquares(f.lines)]))
    : undefined;
  const live = bundle.facts.filter((f) => {
    // 2 — HIS VOICE (`hisVoice.ts`, David 2026-12-04): a noise computer's line
    // is held on every surface the coach narrates, under its own name. What
    // the student ASKED (a chat question, a tapped read) is answered in full.
    if (posture !== 'asked' && !inHisVoice(f)) { provenQuiet.push({ text: f.text, why: 'not-his-idea' }); return false; }
    // 2a — THE BOARD (`boardState`), before anything is weighed: a claim the
    // board forbids here is not a candidate at all.
    const veto = boardVeto(f.kind, bundle.board, f.squares, FACT_ROLE[f.kind] === 'teach' ? mateSquares : undefined);
    if (veto) { provenQuiet.push({ text: f.text, why: veto }); return false; }
    if (HABIT_KINDS.has(f.kind)) return true;
    // THE FADE, one rule with Learn (`fadeText`): amber speaks its short form,
    // green is silent (David 2026-11-16: "Green silent"); a DESCRIPTION in a
    // proven layer goes quiet below its value bar.
    const level = shortenLevel(levels, f.skill, f.kind);
    if (FACT_ROLE[f.kind] === 'teach') {
      // GREEN IS SILENT (David 2026-11-16), but a moment that is the board's
      // (a blunder, an only move, a live hang) still says the point: a green
      // skill's miss is explained, and it counts against the green.
      if (level === 'silent') {
        if (!SPEAKS_ON_IMPORTANCE.has(importance.tier)) { provenQuiet.push({ text: f.text, why: 'proven' }); return false; }
        faded.set(f, 'short');
        return true;
      }
      if (level) faded.set(f, level);
      return true;
    }
    if (student.layers[FACT_LAYER[f.kind]] !== 'green') return true;
    if (valueOf(f) >= GREEN_QUIET_BELOW) return true;
    provenQuiet.push({ text: f.text, why: 'proven' });
    return false;
  });
  const roleOf = (f: DoorFact): FacetRole => FACT_ROLE[f.kind];
  const selection = selectFacts(
    live,
    importance.tier,
    student.weaknesses,
    {
      alreadySaid: bundle.alreadySaid,
      order: { rank: value, bar: barForTier(importance.tier) },
      // The floor sweeps trivia — a DESCRIPTION not worth its breath. A
      // teaching point is never trivia; whether it speaks is steps 1–2's call.
      exemptFromBar: new Set(live.filter((f) => roleOf(f) === 'teach').map((f) => f.id)),
    },
  );
  // 4b — TEACHING POINTS FIRST (2026-09-23). A description speaks only where it
  // supports a teaching point on this ply. One role table (`FACT_ROLE`) over
  // both vocabularies. Only review has a move-reason line (`[does]`) to keep on
  // a ply with no teaching point.
  const support = supportedFacts(selection.spoken, roleOf);
  // 4c — THE PICTURE KEEPS THE DETAIL (WO-PICTURE-01 P4, David 2026-11-19: "We
  // also need to not drop the lesser valued facts … Otherwise we just have an
  // outline"). A description the floor swept still speaks when the picture
  // links it to a teaching point that speaks — a different fact about the same
  // piece on the same square of the same board. It is heard right after that
  // point, as its detail. A
  // duplicate (`subsumed`), a sentence already said, a proven layer and a board
  // veto stay quiet: those are verdicts on the fact itself, not lost detail.
  const picture = buildPicture(live);
  const byText = new Map<string, DoorFact>();
  for (const f of live) if (!byText.has(f.text)) byText.set(f.text, f);
  const conclusions = support.spoken.filter((f) => roleOf(f) === 'teach');
  const detailOf = new Map<string, DoorFact>();
  const keptQuiet: QuietFact[] = [];
  for (const q of [...selection.quiet, ...support.quiet]) {
    const f = q.why === 'below-bar' || q.why === 'unsupported' ? byText.get(q.text) : undefined;
    const by = f ? conclusions.find((c) => isDetailOf(picture, c.id, f.id)) : undefined;
    if (f && by && !detailOf.has(f.id)) detailOf.set(f.id, by);
    else keptQuiet.push(q);
  }
  const details = [...detailOf.keys()].map((id) => picture.entries.get(id)?.fact).filter((f): f is DoorFact => f !== undefined && live.includes(f as DoorFact));
  support.spoken.push(...details);
  const quietAll: QuietFact[] = [...provenQuiet, ...keptQuiet];
  // 5 — THE ORDER: the same values, highest first — and SUPPORT FOLLOWS WHAT
  // IT SUPPORTS. A description speaks only because a teaching point names its
  // squares, so it is heard after that point, never ahead of it (Learn +
  // Review audits 2026-10-15: "Your bishop on c4 now joins the fight for d5"
  // led, and the move's reason — it clears the way to castle — came second).
  // ONE THOUGHT, IN DANYA'S ORDER (WO-ONE-COACH-01): what is in danger, the
  // opening's name, what the move changed, what theirs changed, the choices,
  // "not yet", the line, the idea on the board, the verdict, the habit — and
  // inside a step, the same values. Review used to say the cost first and the
  // line it played out after the habit; every surface through this door now
  // speaks the order Learn and the lessons do. A fact's step is its own,
  // derived from its kind (`coachFact.placeFact`).
  const order = new Map(value);
  const stepOrder = new Map<string, number>();
  for (const f of support.spoken) stepOrder.set(f.id, THOUGHT_ORDER[f.step]);
  for (const [id, by] of detailOf) {
    order.set(id, Math.min(value.get(id) ?? 0, (value.get(by.id) ?? 0) - 0.5));
    stepOrder.set(id, stepOrder.get(by.id) ?? 0);
  }
  for (const f of support.spoken) {
    if (roleOf(f) !== 'describe' || detailOf.has(f.id)) continue;
    const supportedBy = support.spoken
      .filter((u) => roleOf(u) === 'teach' && u.squares.some((sq) => f.squares.includes(sq)));
    const supported = supportedBy.map(valueOf);
    if (supported.length) {
      order.set(f.id, Math.min(valueOf(f), Math.max(...supported) - 0.5));
      // A description is heard in the step of the point it supports.
      stepOrder.set(f.id, Math.max(...supportedBy.map((u) => stepOrder.get(u.id) ?? 0)));
    }
  }
  const spokenFacts = [...support.spoken].sort((x, y) => ((stepOrder.get(x.id) ?? 0) - (stepOrder.get(y.id) ?? 0)) || ((order.get(y.id) ?? 0) - (order.get(x.id) ?? 0)));
  const spoken = spokenFacts.map((f) => f.text);
  let methodKind: (typeof HABIT_KIND)[MethodHabit] | null = null;
  let methodBeat: string | null = null;
  // 6 — THE METHOD, last. Ranked lowest so it CLOSES the beat: the board fact,
  // then the principle it broke, then the habit that finds it next time.
  if (method) {
    // The habit bar is the STUDENT'S OWN RECORD, not a flat number. `habitNeed`
    // passed by the caller wins; otherwise it is derived here from the weakness
    // spine, so every surface gets the same answer from the same door.
    const coveredHabits = new Set<MethodHabit>();
    for (const [fact, habit] of method.habitByFact ?? []) if (spoken.includes(fact)) coveredHabits.add(habit);
    const beat = methodBeatRead(
      { ...method, tier: importance.tier, habitNeed: method.habitNeed ?? habitNeedFrom(student.weaknesses), coveredHabits },
      method.ply ?? 0,
    );
    if (beat) { spoken.push(beat.text); methodBeat = beat.text; methodKind = HABIT_KIND[beat.habit]; }
  }
  // A ply whose every fact was a description with no teaching point to
  // support says nothing — and says WHICH gate closed it, rather than
  // reporting `speak: true` over an empty list.
  if (spoken.length === 0) {
    const boardQuiet = provenQuiet.filter((q) => q.why === 'in-flux' || q.why === 'beside-mate').length;
    // Every live fact already heard this game: the row closed on SAY-ONCE,
    // not for want of a teaching point (G2b, prod 2026-10-06).
    // Judged over the LIVE facts only: a fact the board vetoed before
    // selection (in-flux, beside-mate, proven) was never a candidate, so it
    // cannot make a said-already row read as unsupported (prod Learn audit
    // 2026-10-14: one fact said already, one in flux, filed "unsupported").
    const liveQuiet = quietAll.slice(provenQuiet.length);
    const allSaid = liveQuiet.length > 0 && liveQuiet.every((q) => q.why === 'said-already');
    const reason = bundle.facts.length === 0 ? 'empty'
      : live.length === 0 ? (boardQuiet === provenQuiet.length ? 'board' : 'proven')
        : allSaid ? 'said-already'
          : 'unsupported';
    // THE GATE THAT CLOSED THE ROW NAMES EVERY FACT ON IT (B9). A fact that
    // lost a subsumption to a description — which then had no teaching point
    // to support it — was silenced by SUPPORT, not by the collapse: nothing
    // from its claim speaks. Filing it `subsumed` on a silent row reported a
    // second mechanism for one silence (prod review 2026-09-24). Only the
    // collapse is refiled: `proven` and `said-already` are separate verdicts on
    // the fact itself (the student owns the layer / already heard it), and keep
    // their own names.
    const quiet = reason === 'unsupported'
      ? quietAll.map((q) => (q.why === 'subsumed' ? { ...q, why: 'unsupported' as const } : q))
      : quietAll;
    return emit(posture, { ...base, speak: false, reason, teaches: false, spoken, quiet, ...proofLedger([]) }, student, null, bundle.facts, null);
  }
  // The habit's own kind teaches (`FACT_ROLE.method`), so a ply where only the
  // method spoke still taught.
  const teaches = methodKind !== null || spokenFacts.some((f) => roleOf(f) === 'teach');
  // Said shorter — keyed by the words the surface renders.
  const fadedSpoken = new Map([...faded].filter(([f]) => spokenFacts.includes(f)).map(([f, l]) => [f.text, l] as const));
  return emit(posture, { ...base, method: methodBeat, speak: true, reason: 'spoken', teaches, spoken, quiet: quietAll, faded: fadedSpoken, ...proofLedger(spokenFacts) }, student, methodKind, bundle.facts, spokenFacts[0] ?? null, spokenFacts);
}

/** WHICH HABITS THIS STUDENT KEEPS BREAKING, read off the weakness spine.
 *
 *  A method beat is earned by RECURRENCE, not by the size of one slip (David
 *  2026-09-16, after his Alapin review spoke zero method). The spine already
 *  tracks recurrence per cluster; this joins those clusters to the habit that
 *  would have caught them.
 *
 *  Matching is on `clusterId`, the spine's documented join key — never on
 *  `label`, which is display text and is explicitly "never used for matching".
 *  A cluster must be genuinely open (`openCount > 0`): a hole the student has
 *  since closed is not a habit they still need taught. */
export function habitNeedFrom(weaknesses: readonly WeaknessSignal[]): HabitNeed {
  const need: HabitNeed = {};
  for (const w of weaknesses) {
    const habit = habitForCluster(w.clusterId);
    if (!habit) continue;
    const standing = standingOf(w);
    // Worst standing wins: two clusters map to one habit (hung-material and
    // missed-opponents-threat are both 'opponent-threat'), and a habit they
    // still break in ONE of them is still open.
    if (standing === 'open' || need[habit] === undefined) need[habit] = standing;
    else if (standing === 'fading' && need[habit] === 'closed') need[habit] = 'fading';
  }
  return need;
}

/** WHERE ONE CLUSTER STANDS — the lifecycle already computed this; we only read
 *  it. `fixed` means they stopped erring here, so the coach stops warning about
 *  it; `occasional` + improving means they mostly find it now. Everything else
 *  is still open. A cluster with no open instances is closed regardless of what
 *  the lifecycle says, and a cluster the lifecycle never scored (no sample
 *  floor) is treated as OPEN — unknown must never read as "they have it". */
function standingOf(w: WeaknessSignal): HabitStanding {
  if (w.openCount <= 0) return 'closed';
  if (w.lifecycleStatus === 'fixed') return 'closed';
  if (w.lifecycleStatus === 'occasional' && w.trend === 'improving') return 'fading';
  return 'open';
}

/** One cluster id → one habit, or null when the weakness is real but is not a
 *  THINKING habit. Both vocabularies are handled here so a caller never has to
 *  know which one it is holding. */
export function habitForCluster(clusterId: string): MethodHabit | null {
  for (const [re, habit] of ANALYSIS_HABIT) if (re.test(clusterId)) return habit;
  return coachTagHabit(clusterId);
}

/** THE COACH-SIDE TAG → HABIT JOIN, EXHAUSTIVE OVER THE CLOSED SET.
 *
 *  There are TWO weakness vocabularies feeding `clusterId`: the generated
 *  `analysis:*` family (open — `analysis:tactic:${tacticType}`) and the closed
 *  set of misconception tags, mapped straight through by `weaknessSignal.ts`
 *  (`clusterId: w.tag`).
 *
 *  A regex join across both silently missed the two tags that matter most for
 *  the threat habit, on a string NEAR-miss: `missed-opponents-threat` does not
 *  contain "missed-threat", and `hung-material` does not contain "hanging"
 *  (found 2026-09-16). That is the "two enums that mean the same thing and
 *  never reconcile" rot. The closed set is now joined through the ONE method
 *  vocabulary (2026-10-04): `TAG_STEP` (a `Record` over `MisconceptionTagId`,
 *  so a new tag fails to compile until someone decides its step) and
 *  `STEP_METHOD_HABIT` — tag → thinking step → habit. No second tag table.
 *
 *  `null` means "real weakness, but not a THINKING habit" — a positional
 *  principle (king safety, pawn structure, a passive rook) is taught by the
 *  fundamentals layer, not by a method beat. Empty beats generic. */
function coachTagHabit(clusterId: string): MethodHabit | null {
  return Object.prototype.hasOwnProperty.call(TAG_STEP, clusterId) ? habitForTag(clusterId as MisconceptionTagId) : null;
}

/** The GENERATED `analysis:*` family is open (`analysis:tactic:${type}`), so it
 *  matches by prefix — but only on prefixes that are actually emitted by
 *  `weaknessSpine.ts`, listed here rather than guessed. */
const ANALYSIS_HABIT: ReadonlyArray<readonly [RegExp, MethodHabit]> = [
  [/^analysis:missed-threat/, 'opponent-threat'],
  // "doesn't see what is on the board" IS the threat habit — the regex join
  // walked straight past this one.
  [/^analysis:boardvision/, 'opponent-threat'],
  [/^analysis:tactic:/, 'forcing-scan'],
  [/^analysis:conversion/, 'slow-down'],
  [/^analysis:timetrouble/, 'slow-down'],
];

// ON A MISTAKE TURN THE VERDICT SPEAKS FIRST (OS-18; Smith-Morra replay
// 2026-10-20, move 14: "Rd5 was a mistake…" was built at +6.7 s and heard at
// +16.9 s, queued behind the instant "Careful — your bishop on f4 is
// attacked"). The live voice is one queue in the order lines are handed to it,
// so the instant line waits for the verdict to be handed over first — unless
// it is about a mate, which nothing outranks. A turn-order decision, so it
// lives at the door.
/** The side to move (the student, after the reply) mates in one. */
function mateInOne(fen: string): boolean {
  try { return new Chess(fen).moves().some((m) => m.endsWith('#')); } catch { return false; }
}

export function instantWaitsForVerdict(input: {
  /** The move's price when the search has answered, else null. */
  moveCostCp: number | null;
  /** The move may have cost something (no cheap grade from the pre-move fan). */
  verdictUrgent: boolean;
  /** The board the instant line is about (after their reply), student to move. */
  fenAfterReply: string;
  student: 'w' | 'b';
  /** A forced mate leads the instant wave, or the reply mated. */
  mateTurn: boolean;
}): boolean {
  if (input.mateTurn) return false;
  if (threatStakes(input.fenAfterReply, input.student, [])?.mate) return false;
  if (mateInOne(input.fenAfterReply)) return false;
  return input.moveCostCp !== null ? input.moveCostCp >= VERDICT_TURN_CP : input.verdictUrgent;
}

/** The squares the MATING side's moves land on in a mate's own line — the
 *  mating move included — read off the line it carries, so a board fact about
 *  those squares is part of the mate's story without widening the mate fact's
 *  own squares (a wider set let a smaller fact subsume the mate, Légal 5.Nxe5).
 *  The defender's replies are not the mate's story: with their squares in, a
 *  "move your queen away from theirs" line rode beside "you have mate in one"
 *  (Gotham–Jelena baseline, 2026-11-18). */
function mateLineSquares(lines: ReadonlyArray<{ fen: string; sans: readonly string[] }> | undefined): string[] {
  const out: string[] = [];
  for (const l of lines ?? []) {
    try {
      const c = new Chess(l.fen);
      const mater = c.turn();
      for (const san of l.sans) { const mover = c.turn(); const m = c.move(san); if (!m) break; if (mover === mater) out.push(m.to); }
    } catch { /* a line that will not play names no squares */ }
  }
  return out;
}
