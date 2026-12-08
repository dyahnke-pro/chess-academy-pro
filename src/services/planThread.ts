// planThread — THE STUDENT'S STRUCTURAL PLAN ACROSS A GAME (David 2026-10-07:
// "Learn needs to state the structural plans!!" and "The prove it is the part
// that needs to be spoken").
//
// One thread per game, read once per opponent move:
//   • THEIR move is checked against the plan the student heard — stopped with
//     a cause on the board → the proof is said (`planStopped`); twice in a row
//     → "good defending" and the fallback; three → the honest verdict.
//   • THEN the board's plan (`deriveNextPlanFacts`, highest priority first) is
//     stated when there is none, or when the old one is gone: "The plan from
//     here is …", "The new plan is …" after a stop, "The plan changes here —
//     now it's …" when it changed for any other reason.
//   • A plan that changes WITHOUT a proven cause inside PLAN_HOLD_PLIES of the
//     last one is the read wobbling, not the plan — held.
// PURE: no store, no voice. The caller speaks the lines; the game's story
// keeps the thread (`gameStory`'s plan desk, checkpointed by ply) and owns its
// values: a fresh thread is `gameStory.emptyPlanThread`, the copy a turn is
// tried on is the story's `plans()`.
import { openSentence, continueSentence } from '../utils/openSentence';
import { Chess, type Color, type Square } from 'chess.js';
import { deriveNextPlanFacts, planAimKey, type PlanFact, type PlanKind, type StructurePlanFact } from './nextPlans';
import { planStoppedProof, planStoppedLine } from './planStopped';
import { NO_PROOF, type FactProof } from './proof';
import type { FactSeat } from './coachFact';
import { methodRead, methodPlanSentence, whyThisPlan, planWorth, type RouteArrow } from './planChoice';
import { planStepLine } from './planStep';
import { askThenAnswer } from '../utils/thinkPause';
import { classifyPhase } from './gamePhaseService';
import { snapshot, diff, type Relation } from './relations';
import { threadLast, type GameStory, type PictureConclusionId, type ThreadSaid } from './gameStory';


/** The plan kinds in the order `deriveNextPlanFacts` ranks them (lower =
 *  higher priority). A new kind fails to compile until it is placed. */
const KIND_RANK: Record<PlanKind, number> = {
  'king-attack': 0, passer: 1, 'weak-pawn': 2, 'open-file': 3, outpost: 4, 'worst-piece': 5, convert: 6, 'bishop-pair': 7, 'pawn-colour': 8,
};

/** THEIR plan steps worth hearing: pressure on your weak pawn, trading down
 *  while ahead, opening the board for their bishops — each one a thing to
 *  answer. Their worst piece waking up is their business. */
const THEIR_STEP_KINDS: ReadonlySet<PlanKind> = new Set<PlanKind>(['weak-pawn', 'convert', 'bishop-pair']);

/** The one legal move from `fenBefore` that reaches `fenAfter`, as SAN. */
function moveBetween(fenBefore: string, fenAfter: string): string | null {
  const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
  try {
    const c = new Chess(fenBefore);
    for (const m of c.moves({ verbose: true })) {
      const n = new Chess(fenBefore);
      n.move(m.san);
      if (key(n.fen()) === key(fenAfter)) return m.san;
    }
  } catch { /* an unreadable board names no move */ }
  return null;
}

/** A PLAN THAT REPLACES THE ONE THE STUDENT LAST HEARD, said as the change —
 *  the one stem (OS-11 duplicate map #7: planThread and positionFacts each had
 *  their own "The plan changes here"). `infinitive`: the plan's goal as "win
 *  their weak pawn on c3"; `statement`: a sentence about the position. */
export function planChangeSentence(text: string, shape: 'infinitive' | 'statement'): string {
  return shape === 'infinitive'
    ? `The plan changes here — now it's to ${text.replace(/\.$/, '')}.`
    : `The plan changes here: ${continueSentence(text)}`;
}

/** THE STRUCTURE'S OWN PLAN (`structurePlanFact`: the passer, its blockade or
 *  race, the isolani), one at a time — folded in from planMemory (WO-STORY-
 *  MATRIX-01 P1-8b), whose state now lives in the game's story as the
 *  structure thread (`PLAN_GOAL.structure`, the plan's id its variant).
 *
 *  🚨 IDENTITY, NOT PROSE. This compared the rendered SENTENCE once, so a plan
 *  naming a square that moves re-announced itself on every push: "your passed
 *  pawn on b5" became "on b6" and read as a brand-new plan — the coach changing
 *  its mind about the plan it had just told you to carry out. The identity is
 *  the plan's KIND (`StructurePlanFact.id`), so advancing the pawn is `carry`
 *  and only a genuinely different plan (or a race whose winner FLIPPED) is
 *  `changed`. `lastHeard` is the id of the plan the student last heard. */
export function structurePlanEvent(lastHeard: string | null, plan: Pick<StructurePlanFact, 'id'> | null): 'announce' | 'carry' | 'changed' | 'none' {
  if (!plan) return 'none';
  if (lastHeard === plan.id) return 'carry';
  return lastHeard ? 'changed' : 'announce';
}

/** How long a stated plan holds before an unexplained change may replace it. */
export const PLAN_THREAD_HOLD_PLIES = 4;

export interface PlanThread {
  stated: { fact: PlanFact; ply: number } | null;
  stoppedInRow: number;
  wasStopped: boolean;
  lastStatedPly: number | null;
  /** Plans whose HOW has been said this game — said again, a plan names its
   *  goal only (Learn audit 2026-10-15: the passed-pawn how-to three times). */
  howSaid: Set<string>;
  /** The three questions of the method have been asked this game. */
  methodSaid: boolean;
  /** The "why this one and not X?" questions already asked — a repeat is
   *  dropped as said, which left the next plan's reason without its question
   *  (review audit 2026-10-15), so a repeat asks "Why it matters:" instead. */
  whyAsked: Set<string>;
}

/** ADOPT A TRIED TURN ONLY WHAT WAS SAID (A-plan P3, prod Learn 2026-10-16:
 *  the first plan — the one that asks the method — was offered while a threat
 *  led the turn, the door held it, and the thread had already marked it stated,
 *  so the method was never heard all game). A surface runs the turn on a
 *  copy (the story's `plans()`), offers its lines, and hands back the claims
 *  that SPOKE: the copy becomes the thread when one of its lines spoke, or when it offered
 *  none (its bookkeeping still holds). Lines offered and all held leave the
 *  thread as it was, so the plan is offered again on the next calm turn.
 *  Returns whether the trial was adopted. */
export function adoptPlanTrial(thread: PlanThread, trial: PlanThread, offeredClaims: readonly string[], spokenClaims: readonly string[]): boolean {
  if (offeredClaims.length > 0 && !offeredClaims.some((c) => spokenClaims.includes(c))) return false;
  Object.assign(thread, trial);
  return true;
}

/** THE KIND A PLAN LINE IS SAID UNDER (round 5). The plan stated is said as
 *  its plan's own kind — the worst piece's road is the student's wish (what
 *  they would do with a free move, H-WISHLIST: it fires on 4 of his 28 wish
 *  moves and on 2% of the others) — every other plan, and every step, stop
 *  and step of theirs, as the plan now. Exhaustive: a new plan kind answers. */
export const PLAN_STATED_KIND: Record<PlanKind, PlanLineKind> = {
  'king-attack': 'plan-now', passer: 'plan-now', 'weak-pawn': 'plan-now', 'open-file': 'plan-now',
  outpost: 'plan-now', 'worst-piece': 'plan-worst-piece', convert: 'plan-now', 'bishop-pair': 'plan-now', 'pawn-colour': 'plan-now',
};
export type PlanLineKind = 'plan-now' | 'plan-worst-piece';
/** Every kind a plan-thread line is said under — the set a surface reads the
 *  thread's lines by (Review adopts the thread through them). */
export const PLAN_THREAD_KINDS: ReadonlySet<string> = new Set<PlanLineKind>(['plan-now', 'plan-worst-piece']);

interface PlanThreadLine {
  /** The kind it is said under (`PLAN_STATED_KIND`). */
  kind: PlanLineKind;
  text: string;
  squares: string[];
  /** Say-once key for the claim ledger. */
  claim: string;
  /** The plan's GOAL as the plan arc names it (`plan-aim:passer:a`) — shared
   *  with the arc so one plan is announced once (Learn audit 2026-10-15: "The
   *  plan changes here — now it's to get your passed pawn on a7 promoting" and
   *  "Your plan from here: pushing the passed pawn on the a-file" in one turn). */
  aim?: string;
  /** The stop is proven off their move (exact, read from the board); a new
   *  plan is a description of the position. */
  proof: FactProof;
  /** Each step of the plan's routes, hop by hop, on its own board (planChoice). */
  arrows?: RouteArrow[];
  /** WHOSE PLAN THE LINE IS ABOUT — REQUIRED (the one fact's seat): the
   *  student's plan, its step and its stop, or their plan's step. */
  seat: FactSeat;
}

const cap = (s: string): string => openSentence(s);

/**
 * One opponent move. `fenBefore` is the board their move was played from,
 * `fenAfter` the board after it, the student to move. Mutates `t`; returns the
 * lines to say, in order (the stop, then the plan).
 */
export function planThreadTurn(
  t: PlanThread,
  args: {
    ply: number; fenBefore: string; fenAfter: string; student: Color;
    /** The engine's student-POV eval after their move, when the surface has
     *  one — so "convert your extra material" waits for a real edge. */
    studentPovCp?: number | null;
    /** The student's move before their reply, to credit a step of the plan. */
    studentMove?: { fenBefore: string; san: string } | null;
    /** REQUIRED: Learn, before the student's move, holds a plan step that is a
     *  legal move right now (LEARN NAMES NO MOVE UNASKED); Review names it. */
    holdPlayable: boolean;
    /** REQUIRED: the engine's best move for the student on `fenAfter` (UCI),
     *  or null when the surface has none. "Take their pawn first" is said only
     *  when it is the move the engine plays. */
    studentBestUci: string | null;
    /** REQUIRED: Learn says the plan as its goal alone — "now it's to win
     *  their weak pawn on e6" — the way he names a plan mid-game (David
     *  2026-12-06, WO-DANYA-SHAPE game 1: the how, the count and the "why
     *  in that order" ran 80 words a turn). Review, the deep dive, says it all. */
    goalOnly: boolean;
  },
): PlanThreadLine[] {
  const out: PlanThreadLine[] = [];
  // Did their move end the plan? Read first: a plan whose target just left is
  // not credited a step (Review noise walk 2026-10-20: "Your queen to c3 was a
  // step of the plan … Their pawn moved from c5 to c4 … That plan is off").
  const stopProof = t.stated ? planStoppedProof(t.stated.fact, args.fenBefore, args.fenAfter, args.student) : null;
  // THE STUDENT'S MOVE AS A STEP OF THE PLAN — credited before anything else,
  // while the plan they heard still stands.
  if (t.stated && args.studentMove && !stopProof) {
    const step = planStepLine(t.stated.fact, args.studentMove.fenBefore, args.studentMove.san, args.student, 'you', args.fenAfter, !args.holdPlayable);
    // Its proof is the board: the squares the step landed on and the target it serves.
    if (step) out.push({ kind: 'plan-now', text: step.text, squares: step.squares, claim: `plan:step:${t.stated.fact.id}:${args.ply}`, seat: 'student', proof: { kind: 'squares', exact: true, short: step.text, full: step.text, squares: step.squares } });
  }
  // THEIR MOVE AS A STEP OF THEIR PLAN (WO-DECIDER-02): the same reader, the
  // other seat — the board's top plan for them on the board they moved from,
  // and their move carrying it out ("one more piece on your weak pawn on d4 —
  // they hit it twice, you guard it twice"). Past the opening, like the plan.
  if (classifyPhase(args.fenBefore, { ply: args.ply - 1 }) !== 'opening') {
    const enemy: Color = args.student === 'w' ? 'b' : 'w';
    const theirSan = moveBetween(args.fenBefore, args.fenAfter);
    const theirPlan = theirSan ? deriveNextPlanFacts(args.fenBefore, enemy, { namesStudentMoves: true, studentPovCp: null })[0] : undefined;
    const theirStep = theirPlan && theirSan && THEIR_STEP_KINDS.has(theirPlan.kind) ? planStepLine(theirPlan, args.fenBefore, theirSan, enemy, 'them', args.fenAfter, true) : null;
    if (theirStep) out.push({ kind: 'plan-now', text: theirStep.text, squares: theirStep.squares, claim: `plan:their-step:${theirPlan?.id}:${args.ply}`, seat: 'opponent', proof: { kind: 'squares', exact: true, short: theirStep.text, full: theirStep.text, squares: theirStep.squares } });
  }
  // A plan that held long enough means they were not shutting plans down.
  if (t.stated && args.ply - t.stated.ply >= PLAN_THREAD_HOLD_PLIES * 2) t.stoppedInRow = 0;
  if (t.stated) {
    const proof = stopProof;
    if (proof) {
      t.stoppedInRow += 1;
      out.push({ kind: 'plan-now', text: planStoppedLine(proof, t.stoppedInRow, args.fenAfter, args.student), squares: t.stated.fact.squares, claim: `plan:stopped:${t.stated.fact.id}:${args.ply}`, seat: 'student', proof: { kind: 'squares', exact: true, short: proof, full: proof, squares: t.stated.fact.squares } });
      t.stated = null;
      t.lastStatedPly = null;   // a proven stop is not a wobble: the next plan follows at once
      t.wasStopped = true;
    }
  }
  // THE OPENING'S PLAN IS DEVELOPMENT (David 2026-10-19: "the plan in the
  // opening … is to develop all of your pieces in one move and castle the
  // king. the plan in the middle game is to target a weakness"). Before the
  // opening is over (`classifyPhase`, the one definition) the structural
  // plan, the worst piece and the three questions wait: "your worst piece is
  // your rook on a1" on move 4 is true of every opening. The opening lanes
  // carry develop / castle / the centre and the opening's own idea.
  if (classifyPhase(args.fenAfter, { ply: args.ply }) === 'opening') return out;
  // A STUDENT IN CHECK HAS ONE JOB (v5 re-run 2026-10-29, chesscom-147974419492
  // ply 27: "How do you find a plan? First the forcing scan…" said on their
  // Nxd6+). The plan waits for a board where the student chooses.
  try { if (new Chess(args.fenAfter).inCheck()) return out; } catch { return out; }
  const plans = deriveNextPlanFacts(args.fenAfter, args.student, { namesStudentMoves: !args.holdPlayable, studentPovCp: args.studentPovCp ?? null });
  const top = plans[0];
  if (!top) return out;
  // THE PLAN STANDS while the board still offers it — unless a plan of a
  // stronger kind has appeared (a passed pawn outranks an open file: review
  // tape 2026-10-15 held "seize the c-file" through a running a-pawn). A
  // plan of the same or a weaker kind never replaces it (the same tape churned
  // passer → knight outpost → bishop outpost on consecutive turns).
  // Standing, the plan is read off this board — a pawn plan keeps its id while
  // the pawn walks its file, and its squares follow it.
  const standing = t.stated ? plans.find((p) => p.id === t.stated?.fact.id) : undefined;
  if (t.stated && standing && KIND_RANK[top.kind] >= KIND_RANK[t.stated.fact.kind]) {
    t.stated = { ...t.stated, fact: standing };
    return out;
  }
  if (t.lastStatedPly !== null && args.ply - t.lastStatedPly < PLAN_THREAD_HOLD_PLIES) return out;   // a wobble
  // The how-to is taught once a game per plan; a plan restated names its goal.
  const fullBody = top.text.replace(/^the plan from here is to /i, '');
  const body = t.howSaid.has(top.id) || args.goalOnly ? fullBody.split(/\. Here's how: /)[0] : fullBody;
  const said = t.wasStopped
    ? `The new plan is to ${body}.`
    : t.stated || t.lastStatedPly !== null
      ? planChangeSentence(body, 'infinitive')
      : args.goalOnly ? `${cap(top.text.split(/\. Here's how: /)[0])}.` : `${cap(top.text)}.`;
  // HOW IT WAS FOUND, the first time a plan is stated: the three questions,
  // a pause to think, then the answers and the plan they lead to.
  // The method leads only where its answers ARE the plan: a passed pawn or an
  // extra piece to convert outranks all three questions, and saying the
  // questions before an unrelated plan is what made them not line up.
  const methodOwns = top.kind !== 'passer' && top.kind !== 'convert';
  const read = !t.methodSaid && methodOwns && !args.goalOnly ? methodRead(args.fenAfter, args.student, args.holdPlayable, args.studentBestUci) : null;
  const mp = read ? methodPlanSentence(read, args.fenAfter) : null;
  // WHY THIS ONE — the reason it outranks the next plan on the board. Asked as
  // a question when no method question already opened the line (one pause).
  const why = args.goalOnly ? null : whyThisPlan(plans);
  const alt = plans.find((p) => p.kind !== top.kind);
  const whyText = why
    ? read
      ? ` Why this one first? ${cap(why)}.`
      : alt && !t.whyAsked.has(alt.goalIng)
        // The question names the plan it beats; the answer is the reason alone.
        ? ` ${askThenAnswer(`Why this one and not ${alt.goalIng}?`, `${cap(planWorth(top))}.`, (m) => (sameOccupant(args.fenAfter, m.fenNow, top.squares[0]) ? `That plan came before ${alt.goalIng} because ${planWorth(top)}.` : null))}`
        : ` Why it matters: ${planWorth(top)}.`
    : '';
  // THE ANSWERS MAKE THE PLAN (planChoice.methodPlan): the steps the three
  // questions found, in the order a strong player plays them, and why that order.
  const text = read && mp ? mp.text : `${said}${whyText}`;
  if (!(read && mp) && why && !read && alt) t.whyAsked.add(alt.goalIng);
  if (read && mp) t.methodSaid = true;
  // The how-to is marked said only when it WAS said: the method's own plan
  // carries the steps instead, so the plan's how waits for its next statement.
  else if (!args.goalOnly) t.howSaid.add(top.id);
  const squares = read && mp ? mp.squares : top.squares;
  const aim = planAimKey(top.kind, top.squares[0] ?? top.file ?? null);
  out.push({ kind: PLAN_STATED_KIND[top.kind], text, squares, claim: `plan:student:struct:${top.id}:${args.ply}`, seat: 'student', proof: NO_PROOF.description, ...(aim ? { aim } : {}), ...(read && mp?.arrows.length ? { arrows: mp.arrows } : {}) });
  t.stated = { fact: top, ply: args.ply };
  t.lastStatedPly = args.ply;
  t.wasStopped = false;
  return out;
}

/** The square still holds what it held when the question was asked — the
 *  plan's target has not been traded, moved or taken, so its reason stands. */
function sameOccupant(fenA: string, fenB: string, sq: string | undefined): boolean {
  if (!sq || !/^[a-h][1-8]$/.test(sq)) return false;
  try {
    const a = new Chess(fenA).get(sq as Square);
    const b = new Chess(fenB).get(sq as Square);
    return a?.type === b?.type && a?.color === b?.color;
  } catch { return false; }
}


// ── THE PICTURE'S CONCLUSIONS, CARRIED ACROSS THE GAME ─────────────────────
// The picture (`pictureVerdict`, `pictureLedger`) reads one board at a time:
// the target, the plan, the verdict, their resource. Read again on the next
// board it says the same thing again, as news — and a target that moved said
// "The target is d6" with no word about c5. The game's story keeps each one as
// a thread (`PLAN_GOAL.picture*`, the conclusion its variant), and THIS is
// the plan thread's rule for them, the same identity rule the structure's
// plan keeps (`structurePlanEvent`): the same conclusion is `carry` (said
// once), a new one is `changed` — said as the change, with its cause off the
// two boards. A target or a plan never switches with nothing changed on the
// board: no cause, it is held, the way a wobbling plan is (`planThreadTurn`).

/** What the story says of each conclusion's thread: its last statement. */
export type ConclusionMemory = Pick<GameStory, 'threads'>;

const PIECE_NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

function pieceAt(fen: string, sq: string): { color: Color; type: string } | null {
  try { const p = new Chess(fen).get(sq as Square); return p ? { color: p.color, type: p.type } : null; } catch { return null; }
}
function countOf(fen: string, color: Color, type: string): number {
  try { return new Chess(fen).board().flat().filter((c) => c && c.color === color && c.type === type).length; } catch { return 0; }
}
const ownerWord = (c: string, student: Color): string => (c === student ? 'your' : 'their');
const codeWords = (code: string, sq: string, student: Color): string => `${ownerWord(code[0], student)} ${PIECE_NAME[code[1]]} on ${sq}`;

/**
 * WHY A CONCLUSION'S SQUARE CHANGED between the board it was stated on and the
 * board now — read off the two boards' relations (`relations.diff`), never
 * made up: the old square's piece gone (taken or moved), guarded now, or no
 * longer hit; the new square's piece hit now, or its guard gone. Null when
 * nothing on the two squares changed — then the conclusion has no cause to
 * change, and it is held.
 */
export function conclusionCause(oldFen: string, nowFen: string, oldSq: string | null, newSq: string | null, student: Color): string | null {
  const a = snapshot(oldFen);
  const b = snapshot(nowFen);
  if (!a || !b) return null;
  const d = diff(a, b);
  const on = (rs: readonly Relation[], kind: Relation['kind'], sq: string): Array<Extract<Relation, { kind: 'guard' | 'attack' }>> =>
    rs.filter((r): r is Extract<Relation, { kind: 'guard' | 'attack' }> => r.kind === kind && 'square' in r && r.square === sq);
  if (oldSq && oldSq !== newSq) {
    const was = pieceAt(oldFen, oldSq);
    const now = pieceAt(nowFen, oldSq);
    if (was && (!now || now.color !== was.color || now.type !== was.type)) {
      const name = `${ownerWord(was.color, student)} ${PIECE_NAME[was.type]} on ${oldSq}`;
      const taken = countOf(nowFen, was.color, was.type) < countOf(oldFen, was.color, was.type);
      return `${name} ${taken ? 'is gone' : 'has moved'}`;
    }
    if (was) {
      const g = on(d.gained, 'guard', oldSq)[0];
      if (g) return `${ownerWord(was.color, student)} ${PIECE_NAME[was.type]} on ${oldSq} is guarded by ${codeWords(g.byPiece, g.by, student)} now`;
      const lost = on(d.lost, 'attack', oldSq)[0];
      if (lost && on(b.relations, 'attack', oldSq).length === 0) return `${codeWords(lost.byPiece, lost.by, student)} no longer hits the ${PIECE_NAME[was.type]} on ${oldSq}`;
    }
  }
  if (newSq) {
    const here = pieceAt(nowFen, newSq);
    if (here) {
      const hit = on(d.gained, 'attack', newSq)[0];
      if (hit) return `${codeWords(hit.byPiece, hit.by, student)} now hits ${ownerWord(here.color, student)} ${PIECE_NAME[here.type]} on ${newSq}`;
      const unguarded = on(d.lost, 'guard', newSq)[0];
      if (unguarded) return `${ownerWord(here.color, student)} ${PIECE_NAME[here.type]} on ${newSq} lost its guard on ${unguarded.by}`;
    }
  }
  return null;
}

/** What the story does with one conclusion read now. */
export type ConclusionTold = 'new' | 'same' | 'changed' | 'held';

/** One conclusion against its thread: `new` (never stated), `same` (stated,
 *  unchanged — not news), `changed` (said as the change), `held` (it changed
 *  with nothing on the board to say why). The cause rides a `changed`. */
export function tellConclusion(memory: ConclusionMemory, c: PictureConclusionId, student: Color): { told: ConclusionTold; cause: string | null; last: ThreadSaid | null } {
  const last = threadLast(memory, c.key);
  const event = structurePlanEvent(last?.variant ?? null, { id: c.variant });
  if (event === 'announce' || event === 'none') return { told: 'new', cause: null, last };
  if (event === 'carry') return { told: 'same', cause: null, last };
  if (!c.needsCause) return { told: 'changed', cause: null, last };
  const at = last?.at ?? null;
  const cause = at ? conclusionCause(at.fen, c.fen, at.square, c.square, student) : null;
  return { told: cause ? 'changed' : 'held', cause, last };
}

const capFirst = openSentence;

/**
 * THE PICTURE'S FACTS, TOLD AGAINST THE GAME'S STORY — on every surface that
 * has a story (Learn, Review, Learn's "read this position"). An unchanged
 * conclusion is dropped (said once); a changed one is said as the change,
 * its cause first ("Their pawn on c5 is gone. The target is now the pawn on
 * d6: …"); one that changed with no cause is held. Facts in one batch are
 * told in order, each against what the batch said before it. A fact with no
 * conclusion passes untouched. Pure: the surface commits what its door keeps.
 */
export function tellPictureFacts<F extends { text: string; claims: readonly string[]; conclusion?: PictureConclusionId }>(facts: readonly F[], memory: ConclusionMemory, student: Color): F[] {
  const batch = new Map(memory.threads);
  const out: F[] = [];
  for (const f of facts) {
    const c = f.conclusion;
    if (!c) { out.push(f); continue; }
    const r = tellConclusion({ threads: batch }, c, student);
    if (r.told === 'same' || r.told === 'held') continue;
    const said: ThreadSaid = { ply: Number.MAX_SAFE_INTEGER, kind: 'stated', variant: c.variant, board: null, at: { fen: c.fen, square: c.square } };
    batch.set(c.key, { said: [...(batch.get(c.key)?.said ?? []), said] });
    if (r.told === 'new') { out.push(f); continue; }
    // A change with its cause is a new sentence on this board: the claim said
    // with the old one (a target that comes back) must not hold it. A change
    // that carries itself (a verdict, the ledger, their resource) keeps its own
    // claims — its content is the claim, and a content said before is not news.
    if (!r.cause) { out.push({ ...f, text: c.changedText }); continue; }
    out.push({ ...f, text: `${capFirst(r.cause)}. ${c.changedText}`, claims: f.claims.map((k) => `${k}@${c.fen.split(' ')[0]}`) });
  }
  return out;
}
