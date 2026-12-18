// coachDecisionEvents — ONE leaf signal: "the deciding computer just decided".
//
// WHY THIS EXISTS (David 2026-09-20: "I want audit tools on all algo based
// builds"). Everything the coach says passes through `coachDecider.decide()`,
// and until now that computer emitted NOTHING — no `logAppAudit`, no analytics,
// on any path. So the weighting was observable only by reading narration and
// judging it by eye, which is how every real defect of 2026-09-20 was found and
// exactly what does not scale: nothing would notice a term's contribution
// drifting, a fact being subsumed that should have spoken, or one term
// dominating every ply. An algo whose decisions cannot be inspected is the same
// class of problem as an audit that reports green having verified nothing.
//
// WHY A LEAF, and not a `logAppAudit` call inside the decider. `appAuditor`
// reaches Dexie, and `decide()` is a pure computer — a fact-computer that has
// to import the database to report on itself is no longer a fact-computer, and
// the repo already says a leaf must not import the db or the store to learn
// anything. Same shape as `weaknessModelEvents`: this module imports NOTHING,
// the decider emits, and a subscriber wired at boot forwards to the audit log.
//
// WHAT THE ROW IS FOR. Not prose — DISTRIBUTIONS. With one row per decision an
// audit can assert the shape of the weighting (which term carried the ply, how
// often the floor swept something, what subsumption collapsed) instead of a
// human noticing a sentence. A row nobody asserts on is decoration, so the rule
// is: emitting is half the build, and an audit contract on the rows is the
// other half.

/** One decision by the one deciding door. Every field is already computed by
 *  `decide()`; nothing here is derived a second time. */
export interface CoachDecisionRow {
  /** Which surface asked, and under which posture it was judged. */
  posture: 'walk' | 'interrupt' | 'asked';
  /** The moment's computed standing. */
  tier: string;
  rank: number;
  /** Did the coach speak at all, and if not, WHICH gate closed it —
   *  'importance' (the moment) or 'need' (this student). The two are different
   *  diagnoses and collapsing them is how a posture bug hides. */
  speak: boolean;
  reason: string;
  /** The teach meter: a spoken row where only descriptions spoke reads
   *  `false`. Audits hold the share of `teaches` among spoken rows. */
  teaches: boolean;
  /** The student's own NEED VERDICT at this ply, when the surface computed
   *  one; `null` means it supplied none — itself worth seeing, since absent
   *  need reads as SPEAK by the cold-start rule.
   *
   *  It is the verdict and NOT the score on purpose: `StudentContext.need` is
   *  typed `{ speak: boolean } | null`, so the score genuinely does not reach
   *  this door. Emitting one here would mean inventing a number the computer
   *  never saw. The score's distribution belongs to a second emission inside
   *  `computeNeed`, where it is actually computed — that is `NeedScoreRow`
   *  below; join the two on the ply rather than faking a score here. */
  needSpeak: boolean | null;
  /** Which arm earned naming the student's next move here — 'deciding' (the
   *  board), 'phase-record' / 'motif-record' (their own record), 'none' (it
   *  was held back), or null when this was not a live next-move question. */
  moveAdvice: string | null;
  /** How many facts survived, and how many the selector silenced. */
  spokenCount: number;
  quietCount: number;
  /** Facts said SHORTER for this student's record (`recordShortening`): the
   *  amber half of the one shortener. Green-silenced facts count in
   *  `quietBy.proven`. */
  shortenedCount: number;
  /** WHICH MECHANISM silenced them, counted. 'subsumed' (collapsed as one
   *  claim about one geometry), 'below-bar' (the floor), 'said-already' (the
   *  say-once pass), and — when the DOOR closed before any fact was weighed —
   *  'importance' (the moment) or 'need' (this student), the same two names
   *  `reason` carries. A spike in one of these is a different bug from a spike
   *  in another, and `quietCount` alone cannot tell them apart — which is how
   *  a subsumption widening and a floor raise look identical from outside. */
  quietBy: Record<string, number>;
  /** The subsumption pairs, [loser, winner] — the answer to "which claim ate
   *  which". Already computed by `factSelector` (`QuietFact.by`) and thrown
   *  away at this boundary until now.
   *
   *  The texts are CLIPPED to a prefix. That is a telemetry-payload decision,
   *  not a cap on teaching: nothing here reaches a student, and a prefix
   *  identifies the claim well enough to trend it. */
  subsumed: Array<[string, string]>;
  /** Whether a method beat closed the beat — the habit teaching, which is the
   *  half of the coach that was near-silent before 2026-09-16. */
  method: boolean;
  /** THE COMPUTED ORDER (2026-09-23): how many of the ply's facts carried
   *  STAKES — material from the computer that made them — and whether the
   *  first fact spoken was one of them (`null` when nothing spoke). A run in
   *  which no fact ever carries stakes means the wire does not fire and every
   *  ply is ordered by the tie table alone. */
  stakedCount: number;
  leadStaked: boolean | null;
  /** CONCLUSIONS THAT SPOKE WITHOUT THEIR PROOF (one-coach P3) — a cost, a
   *  threat, a tactic said with nothing behind it. The backlog the door will
   *  refuse once it reaches zero. */
  unproven: number;
  /** Their kinds — which producers owe a proof. */
  unprovenKinds: string[];
  /** HOW EACH FACT THAT SPOKE AFTER THE LEAD IS JOINED TO IT (P1-11): cause
   *  → effect (the lead's line changes a relation it stands on), a shared
   *  square, or nothing — counted. Phase 2's thread round seats by these
   *  links; a run where cause-effect never fires means the needs/causes reader
   *  never meets the door's facts. */
  supportLinks: { 'cause-effect': number; square: number; none: number };
}

type Listener = (row: CoachDecisionRow) => void;

const listeners = new Set<Listener>();

/** Subscribe. Returns the unsubscribe. */
export function onCoachDecision(cb: Listener): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** Emit. Never throws into the caller — a decision must not fail because
 *  telemetry did, which is the same reason `recordCapabilityEvidence` swallows
 *  its own errors. */
export function emitCoachDecision(row: CoachDecisionRow): void {
  for (const cb of listeners) {
    try { cb(row); } catch { /* telemetry never breaks the coach */ }
  }
}


/** One NEED computation — the student term, broken out PER TERM.
 *
 *  WHY IT LIVES BESIDE `CoachDecisionRow` and not in its own leaf. It is the
 *  same signal class (an algo reporting how it weighted), the same subscriber,
 *  and the same gate table; a second module would be the start of the
 *  hand-maintained-lists failure this repo keeps paying for. What it is NOT is
 *  a field on the decision row: `decide()` receives the VERDICT and never the
 *  score, so the score can only be honest where it is computed.
 *
 *  This is the answer to "which term carried the ply". A weighted sum whose
 *  terms cannot be separated can only be judged by its output, and a term
 *  quietly contributing nothing — or one dominating every ply — looks
 *  identical from there. */
export interface NeedScoreRow {
  ply: number;
  /** The clamped 0–100 result and the verdict it produced. */
  score: number;
  speak: boolean;
  /** True when the cold-start PRIOR decided instead of data — a score that is
   *  the rating's opinion, not the student's record, and must never be read as
   *  evidence about them. */
  prior: boolean;
  /** Per-term contribution, BEFORE the clamp. Negative is a lowering term
   *  (only `capability` can be), 0 means the term did not fire. Named so a
   *  distribution can be taken per term rather than per ply. */
  terms: Record<string, number>;
}

type NeedListener = (row: NeedScoreRow) => void;
const needListeners = new Set<NeedListener>();

/** Subscribe to need computations. Returns the unsubscribe. */
export function onNeedScore(cb: NeedListener): () => void {
  needListeners.add(cb);
  return () => { needListeners.delete(cb); };
}

/** Emit. Never throws into the caller, same contract as the decision emit. */
export function emitNeedScore(row: NeedScoreRow): void {
  for (const cb of needListeners) {
    try { cb(row); } catch { /* telemetry never breaks the coach */ }
  }
}

/** Test/boot helper — drop every listener. */
export function resetCoachDecisionListeners(): void {
  listeners.clear();
  needListeners.clear();
}

/** One decision of the LEARN door (`learnTurnDoor.decideTurn`) — which lanes
 *  were offered, which spoke, which led, which the one-thought rule held
 *  (2026-09-30: every deciding computer emits; the Learn door was the one that
 *  only logged when it held everything). Lane names only, never prose. */
export interface LearnTurnRow {
  /** FIX K: the moment's slots — `filled:<lane>`, `empty:held:<why>` or
   *  `empty:no-candidate` — and the words the turn spoke. */
  slots?: Record<string, string>;
  words?: number;
  /** THE PROCESS CUE asked before the move (COACH-PERSONA §3): its words, the
   *  board's decision gap and the threat-check standing that earned it. */
  processCue?: { text: string; gapCp: number; threatState: string; ply: number } | null;
  offered: string[];
  spoke: string[];
  lead: string | null;
  /** THE TURN'S MOMENT FOR THE MOVE TO COME (WO-COACH-NEXT-TO-YOU-01 C1):
   *  `question` (the question before the student's move), `build` (the plan
   *  that builds a chance) or `bait` — null when the move to come got nothing.
   *  Absent on rows older than this build. */
  moment?: string | null;
  /** Their move was read beside it (moment 1, the thought's first step). */
  readTheirMove?: boolean;
  /** WHETHER LEARN SPEAKS THIS TURN (`learnMoment`, David 2026-11-18): a
   *  correction, a right move at a real decision, or quiet; null on a bare
   *  door with no turn. A quiet turn speaks only what speaks at any moment. */
  turnMoment?: 'correction' | 'decision' | 'quiet' | null;
  /** The lanes that spoke under the door's own any-moment rule
   *  (`speaksAnyMoment`) — so an audit reads the rule off the row instead of
   *  keeping a copy of the lane list that drifts (LQ kept one, and went red
   *  the day the opening's name joined the rule). Absent on older rows. */
  spokeAnyMoment?: string[];
  /** The decision's why unit on this turn: built, the reason it was not, or
   *  null when none was asked (`LearnTurnTag.whyUnit`). Absent on older rows. */
  whyUnit?: WhyUnitState | null;
  held: string[];
  /** Lanes that spoke short because the skill is proven (the fade). */
  faded: string[];
  /** Conclusions that spoke on the `stated` escape (no proof) — the P3
   *  backlog, measured live on Learn as it is on the other surfaces. */
  unproven: number;
  unprovenLanes: string[];
  /** THE WHY THAT WAS COMPUTED AND NOT SAID (David 2026-10-13: "how many of
   *  those statements are calculated, just not spoken?"). Spoken lanes whose
   *  fact carries a real Proof the spoken words do not contain — the reason
   *  waits for the Why tap. */
  proofUnsaid: string[];
  /** Held lanes whose fact carried a real Proof — a computed reason the door
   *  kept quiet. */
  heldWithProof: string[];
  /** Held lanes whose fact carried a stake (a computed consequence). */
  heldStaked: string[];
  /** Why each held lane was held (the door's own reason: verdict-turn,
   *  mate-turn, danger-waits, subsumed, restates, off-topic, aside). */
  heldWhy: Record<string, string>;
  /** Lanes the voice package REFUSED before the door decided (a repeat, a
   *  claim already said, a sentence untrue on the board), with its reason —
   *  so no offered lane goes silent without a named cause. */
  refusedWhy?: Record<string, string>;
  /** The kinds of the facts that spoke, where the producer named one (the
   *  position-facts clauses: deliberation, your-habit, …). */
  spokeKinds?: string[];
  /** POINTERS (WO-LEARN-SWING-01, David 2026-11-05): the skills a held-form
   *  pointer was said for this turn (red or grey in the record), and the ones
   *  held because the record has proven them (amber or green). */
  pointers?: { said: string[]; heldByRecord: string[] };
  /** WHERE EACH OFFERED LANE'S WORTH CAME FROM (2026-11-05, the learned
   *  decider): 'learned' — his measured rate for the fact's kind in this kind
   *  of moment (`deciderWeights`); 'lane' — the lane's own number, its kind not
   *  yet measured; 'stake' — what is at stake decided. An audit reads how much
   *  of a turn his data actually ranked. */
  worthFrom: Record<string, 'learned' | 'lane' | 'stake'>;
  /** THE REASON FOR THE STUDENT'S OWN MOVE (David 2026-10-14: "every student
   *  move gets its own reason"). The DNA beat of the own-move lane that spoke:
   *  'affirm' (what the move did well), 'but' (what it gave up), or null when
   *  nothing on this turn spoke about the student's move. */
  ownMove: 'affirm' | 'but' | null;
  /** The lanes that gave the student's move its reason (affirm / but beats). */
  ownLanes?: string[];
  /** The move's reason carries a computed proof (a line, proven squares). */
  ownProven?: boolean;
  /** WHICH TURN this wave belongs to: the student move it answers (`ply`,
   *  the history length after the student's move) for its instant and late
   *  waves, or a phase line. Null from a caller that predates it. */
  turn: LearnTurnTag | null;
  /** When the door decided (ms epoch) and how long the decision took — the
   *  door's own share of a turn's wait (Learn speed, 2026-10-20). */
  decidedAt: number;
  decideMs: number;
}

/** HOW A MOVE'S ONE PRICE WAS SEARCHED (`playedMoveGrade.memoPrice`): the
 *  depth it was asked for, the depth its answer came from, the ms from the ask
 *  to the answer, and whether it deepened because the first search straddled a
 *  band (OS-11: 8.Bxf7+ sat on the mistake/blunder edge and deepened to 16 —
 *  the verdict's real wait, which nothing recorded). */
export interface PriceSearch { baseDepth: number; depthReached: number | null; searchMs: number; deepened: boolean }

/** A Learn door call's place in the game (required at `coachTurn`). */
/** `slipCp`: the cost of the student's slip this turn SAYS (`saidSlipCp` —
 *  the one graded, settled price), null when the grade is quiet — REQUIRED,
 *  so every wave of a verdict turn holds behind the verdict whichever lane
 *  voices it (replay 2026-10-19, 8.Bxf7+), and no wave holds for a verdict
 *  the grade never says (OS-11 C4, 21.Rg5: raw 127cp held three lanes for a
 *  verdict that never came). */
export type LearnTurnTag = {
  /** A PHASE report is a wave of the turn it was read on, never a turn of its
   *  own (Smith-Morra replay 2026-10-19: decided sentence by sentence with no
   *  turn, six lines dripped out after 8.Bxf7+'s verdict). It carries that
   *  turn's ply, cost and trade, so the verdict and trade holds see it. */
  kind: 'instant' | 'late' | 'phase';
  ply: number;
  slipCp: number | null;
  /** REQUIRED: the move's one price is SETTLED (`MovePrice.settled`) — false
   *  while it straddles a band within the search's noise and is still
   *  deepening. An affirm never speaks on an unsettled price (10.Bf4: the
   *  depth-14 59cp was praised; deeper it is a mistake). */
  priceSettled: boolean;
  /** REQUIRED: how the price this wave read was searched (`MovePrice.search`),
   *  or null when the wave was decided before the price landed. */
  price: PriceSearch | null;
  /** REQUIRED: the square of a trade still in progress — the opponent just
   *  captured and the student can take back there (`pendingRecapture`, the
   *  one in-flux definition) — or null. Plans and ideas wait until it is done. */
  midExchange: string | null;
  /** REQUIRED: the student's move was a right move at a real decision — the
   *  only move that held, or the clearly best one (`gradePlayedMove`'s
   *  reason), never a recapture — or null. A turn with no correction and no
   *  decision is quiet (`learnMoment`, David 2026-11-18). */
  decision: LearnDecision | null;
  /** REQUIRED: the decision's why unit (`whyUnit.decisionWhy`, computed once
   *  for the turn) — `built`, or the named reason it could not be built — or
   *  null when no unit was asked (not a decision, or the focus owns the move).
   *  The door holds its own why lanes for the unit ONLY when it was built. */
  whyUnit: WhyUnitState | null;
  /** REQUIRED: the correction's mistake ladder (`mistakeLadder`, built by the
   *  mistake turn) — `built` (it has a rung-1 line, so it says their move,
   *  what the move allowed and the habit), `none` (it was asked and came back
   *  empty: no lesson slot, below the floor, a decided game), or null while
   *  it is not known yet (the instant wave is decided before the reply's
   *  reads). The door holds its own correction lanes for the ladder ONLY
   *  when it was not ruled out — a `none` turn speaks the door's own lanes,
   *  never silence (hand-walk 5.a3, held `ladder-owns` with nothing said). */
  ladder: LadderState | null;
};

/** The correction's ladder on the door's tag (`LearnTurnTag.ladder`). */
export type LadderState = 'built' | 'none';

/** Why a why unit could not be built (`whyUnit.WhyMissing` is this list). */
export type WhyMissingReason =
  | 'no-contrast'     // no other move to weigh it against
  | 'contrast-illegal'
  | 'no-cause'        // the two lines differ by no mate, material, king or bishop pair
  | 'no-proof'        // a difference exists, but past the line's trust
  | 'no-concept';     // a cause with no name in the one concept table
export type WhyUnitState = 'built' | WhyMissingReason;

/** A right move at a real decision (`LearnTurnTag.decision`). */
export type LearnDecision = 'only-move' | 'clear-best';

const learnTurnListeners = new Set<(row: LearnTurnRow) => void>();

export function onLearnTurn(cb: (row: LearnTurnRow) => void): () => void {
  learnTurnListeners.add(cb);
  return () => { learnTurnListeners.delete(cb); };
}

export function emitLearnTurn(row: LearnTurnRow): void {
  for (const cb of learnTurnListeners) {
    try { cb(row); } catch { /* telemetry never breaks the coach */ }
  }
}
