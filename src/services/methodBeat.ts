// methodBeat — HOW TO THINK, computed (David 2026-09-16: "Calling out pins and
// forks isn't teaching. Future moves, how to think, threat identification, that
// is teaching").
//
// The coach was strong at DESCRIBING the board and DIAGNOSING the error, and
// close to silent on METHOD. The whole of the in-flow method teaching before
// this module was one line in `playCommentary` and a paragraph of static copy on
// one drill page (see docs/plans/2026-09-16-teaching-behaviour-audit.md).
//
// A method beat is not a new FACT — it is the procedure the student should have
// run, earned by a fact the app already computed. Every beat here is gated on a
// grounded signal, so it can never become generic advice bolted onto a quiet
// position (G0: the sentence is a template over a computed condition; empty >
// generic).
//
// It ranks LAST in a beat on purpose. The board fact comes first, the principle
// it broke second, and the method is the closing takeaway — "and here is the
// habit that finds it next time." Leading with the habit would preach before
// the student has seen the evidence.
import { openSentence } from '../utils/openSentence';
import { claimKey } from './claimKey';
import { isDecidingMoment } from './nextMoveAdvice';
import type { ImportanceTier } from './narrationImportance';
import type { Proof } from './proof';
import { BLUNDER_CHECK_QUESTION, slipHabit, type SlipRead } from './safetyHabits';

export interface MethodSignals {
  /** The moment's importance tier, from the one deciding computer. */
  tier: ImportanceTier;
  /** What the played move cost, mover-POV cp. null when not a graded move. */
  cpLossCp: number | null;
  /** The engine's move here, SAN — what the method would have found. */
  bestSan: string | null;
  /** Did the student ignore a threat that was already on the board? Comes from
   *  the fundamentals attributor, not from re-reading the position. */
  ignoredThreat: boolean;
  /** Was the student the mover? Method is taught to the person playing. */
  isStudentMove: boolean;
  /** THE HABITS THIS STUDENT'S OWN DATA SAYS THEY KEEP MISSING (David
   *  2026-09-16). Derived in `coachDecider` from the weakness spine — never
   *  re-derived here, and never inferred from the position.
   *
   *  WHY THIS EXISTS. The bars below (cpLoss >= 100, tier critical/only-move)
   *  were set high earlier the same night because the beat was firing on ten
   *  student plies in a row — a drumbeat. That over-corrected: a clean-ish real
   *  game (David's Alapin: 2 inaccuracies, 2 mistakes, nothing sharper) then
   *  heard ZERO method, which is "teachings left out" arriving from the other
   *  side. A flat cp threshold is the wrong instrument for "does this student
   *  need the habit" — their own recurrence is (N2). When their spine flags the
   *  habit, the bar drops to any graded slip. */
  habitNeed?: HabitNeed;
  /** Habits already spoken THIS GAME. Say-once is what stops the drumbeat now,
   *  which is the right place for it: a bar tuned to suppress repetition
   *  suppresses teaching too. Mutated by the caller across the walk. */
  saidHabits?: Set<MethodHabit>;
  /** Habits a fact SPOKEN on this ply already teaches (the leading fundamental
   *  "Checks, captures, threats — …" IS the forcing scan). Said once, never
   *  twice in one breath (KID review tape 2026-10-06). Counted as said. */
  coveredHabits?: ReadonlySet<MethodHabit>;
  /** THE STUDENT'S OWN EVAL at this moment, cp from their seat, or null when
   *  the ply is ungraded. REQUIRED for the conversion habit below: "simplest
   *  wins" is only true when the game is actually won. */
  aheadCp?: number | null;
  /** THE BOARD OFFERS A MOVE THAT THROWS PART OF IT AWAY: a candidate the
   *  student would weigh here costs at least a pawn against the best
   *  (`criticalityScan`'s own gap, read by the caller). The temptation is what
   *  makes the conversion habit a correction rather than a scold at someone
   *  already converting — on a won board with nothing tempting on offer there
   *  is nothing to warn against. */
  strayTempting?: boolean;
  /** THE SLIP ITSELF (WO-STORY-MATRIX-01 P1-9c): the square the student's move
   *  lost a piece on and the square its piece stopped guarding, so the beat
   *  asks the thinking step the slip failed (`slipHabit`, Learn's own slip
   *  question). Absent = the surface has no read of the slip. */
  slip?: SlipRead | null;
}

/** The habit classes the method layer teaches. Named so the say-once ledger and
 *  the need lookup share one vocabulary and cannot drift. */
export type MethodHabit = 'opponent-threat' | 'forcing-scan' | 'slow-down' | 'candidates' | 'what-it-guarded' | 'blunder-check' | 'convert';

/** The fundamentals that ARE a habit's lesson — when one leads a ply, its
 *  habit's method line would say the same thing again. */
export const FUNDAMENTAL_HABIT: Readonly<Record<string, MethodHabit>> = {
  'passive-when-forcing-existed': 'forcing-scan',
  'ignored-threat': 'opponent-threat',
  'walked-into-tactic': 'opponent-threat',
};

/** WHERE THIS STUDENT STANDS ON A HABIT, from their own record (David
 *  2026-09-16: "If the user finds the correct move more often than not maybe it
 *  can stay quiet. But a more complicated position similar to where the user has
 *  misstepped before would warrant the warning").
 *
 *  A boolean could not say that. The weakness lifecycle already computes it:
 *    'closed'  — lifecycle `fixed`: they have stopped erring here. Stay quiet.
 *    'fading'  — `occasional` AND improving: they mostly find it now. Quiet.
 *    'open'    — `persistent` / `emerging` / occasional-not-improving. WARN,
 *                even on a position they would probably have got right, because
 *                this is the shape they have misstepped in before.
 *  ABSENT means UNKNOWN, not closed — a student with no record gets taught
 *  (the cold-start prior; absent data never mutes the coach). */
export type HabitStanding = 'open' | 'fading' | 'closed';

/** Where this student stands on each habit. Absent = unknown = teach. */
export type HabitNeed = Partial<Record<MethodHabit, HabitStanding>>;

/** The habit is owed unless their own record says they have it. */
export function habitIsOwed(need: HabitNeed, habit: MethodHabit): boolean {
  const standing = need[habit];
  return standing !== 'closed' && standing !== 'fading';
}

/** The cp bar for the forcing scan: normally a real cost, but ANY graded slip
 *  when the student's own data says they habitually miss forcing shots. */
const FORCING_CP = 100;
const FORCING_CP_WHEN_NEEDED = 1;
/** Below a KNOWN cost this small the student essentially found the move; there
 *  is nothing to correct, so the corrective beat stays quiet. Deliberately
 *  small — a "did they err at all" test, not a severity bar (the tier already
 *  carries severity, and stacking a bar on it would be the flat-threshold
 *  mistake all over again). */
const SLIP_CP = 30;

/** Stems rotate on the ply so a long game never repeats a sentence verbatim
 *  (the narration-voice rule: vary the stem, never the claim). */
function pick(variants: readonly string[], v: number): string {
  return variants[Math.abs(v) % variants.length];
}

/**
 * The method beat for this moment, or null when none is earned.
 *
 * Ordered by teaching value: the habit that would have found the move beats the
 * general "slow down here", because it is specific.
 */
/** THE KIND OF FACT EACH HABIT IS (2026-11-05, `teachingMoves.ts`): the habit
 *  that asks what THEIR move is doing puts the student in the opponent's
 *  shoes; the forcing scan is checks, captures and threats first; every other
 *  habit is a method. One table for the retrospective and the live habits, so
 *  a new habit fails to compile until it says which kind it is. */
export const HABIT_KIND: Record<MethodHabit | LiveHabit, 'method' | 'opp-think' | 'forcing-scan'> = {
  'opponent-threat': 'opp-think',
  'forcing-scan': 'forcing-scan',
  'slow-down': 'method', candidates: 'method', 'what-it-guarded': 'method', 'blunder-check': 'method',
  'loose-trigger': 'method', 'look-again': 'method', 'calc-now': 'method', 'mark-line': 'method',
  convert: 'method',
};

/** A WON GAME, from the student's own seat: the bar the conversion habit needs.
 *  A piece — below that "anything wins" is not true. */
const CONVERT_CP = 300;

/** The method beat with the habit it teaches (its kind is `HABIT_KIND`). */
export function methodBeatRead(s: MethodSignals, plyForVariety = 0): { habit: MethodHabit; text: string } | null {
  if (!s.isStudentMove) return null; // you teach the method to the player
  // SAY-ONCE per habit per game. A habit is a routine, not a running total —
  // hearing "ask what THEY want" on every slip is nagging, and nagging is how a
  // student learns to tune the coach out. Once it has been taught this game the
  // beat stays quiet and the board facts carry the ply.
  const said = s.saidHabits;
  const need = s.habitNeed ?? {};
  const claim = (h: MethodHabit, text: string): { habit: MethodHabit; text: string } | null => {
    if (s.coveredHabits?.has(h)) { said?.add(h); return null; }
    if (said?.has(h)) return null;
    said?.add(h);
    return { habit: h, text };
  };

  // EVERY HABIT HONOURS THE STUDENT'S OWN STANDING (B11, 2026-09-22). A habit
  // the lifecycle marks `closed` (they stopped erring) or `fading` (they mostly
  // find it now) is not re-taught on this register: the record says they have
  // it, and a correction they have already earned their way out of is nagging.
  // UNKNOWN stays owed — a cold student never meets a mute coach. Until B11
  // only the slow-down beat read the standing, and only on a move played well;
  // the opponent-threat and forcing-scan beats fired on a closed habit exactly
  // as on an open one.
  // 1 — OPPONENT INTENT. They had something going and it was played past. This
  // is the single most common habit gap, and the most teachable.
  if (s.ignoredThreat && habitIsOwed(need, 'opponent-threat')) {
    return claim('opponent-threat', pick([
      'The habit that catches this: before your own idea, ask what THEY want — their threat comes first, every move.',
      'Make this the routine — their threat before your plan. Ask what they are trying to do before you ask what you want.',
      'One question would have caught it: what is their move doing? Answer that before choosing your own.',
    ], plyForVariety));
  }

  // 1b — THE SLIP'S OWN QUESTION. The move lost a piece: what was the moved
  // piece guarding, was the lost one already in danger, or did this move put
  // it there (the blunder check) — the one reading Learn's slip question asks.
  if (s.slip) {
    const q = slipHabit(s.slip, plyForVariety);
    // Both slip questions are "is my move safe?": the record's standing on
    // that one step decides whether either is owed.
    if (q && habitIsOwed(need, 'blunder-check')) return claim(q.habit, q.text);
  }

  // 1c — CONVERTING A WON GAME. Five of the seventeen habits in his own
  // speedrun game are this one lesson, taught at the moment he was a piece up
  // and a thematic rook move was tempting: with that much advantage anything
  // wins, so do not only look for mate — look for material; do not play for a
  // brilliancy prize; get every piece in instead of hunting a sacrifice. The
  // habit layer had nothing like it, because every beat here was earned by an
  // ERROR, and this one is earned by the position.
  //
  // It is a correction, not a scold (David 2026-09-16: "If they make the
  // correct move this phrase shouldn't fire"): the TEMPTATION is what it
  // corrects — the board has to be offering a flourish that does not work. On
  // a won board with nothing flashy on offer there is nothing to warn against
  // and it stays quiet, and the student who played the simple move hears it
  // for the same reason the only-move beat fires on a move they found:
  // recognising the shape IS the lesson.
  if (s.strayTempting && s.aheadCp !== null && s.aheadCp !== undefined && s.aheadCp >= CONVERT_CP
    && habitIsOwed(need, 'convert')) {
    return claim('convert', pick([
      'The habit for a won game: simplest wins. Take the material, bring every piece in, and let the flashy line go.',
      'With this much in hand, do not hunt for the brilliancy. Look for the material-winning move first — mate comes on its own once everything is in.',
      'Routine for positions like this: pick the move that wins something and keeps it simple. The spectacular try is where won games get thrown away.',
    ], plyForVariety));
  }

  // 2 — THE FORCING SCAN. The move that was there was a check or a capture, so
  // the method that finds it is the forcing scan, named concretely.
  // An OPEN forcing-scan habit drops the bar to any graded slip; a closed or
  // fading one leaves the ordinary bar in place.
  const forcingBar = need['forcing-scan'] === 'open' ? FORCING_CP_WHEN_NEEDED : FORCING_CP;
  if (habitIsOwed(need, 'forcing-scan') && s.bestSan && /^[^O]*[x+#]/.test(s.bestSan) && s.cpLossCp !== null && s.cpLossCp >= forcingBar) {
    return claim('forcing-scan', pick([
      'The move you wanted was a forcing one. Start with checks, captures and threats before anything quiet.',
      // Was "When something is available it is usually forcing" — a sentence
      // with no subject a student could act on (review walk 2026-10-04, G2).
      'The move that works is usually a forcing one — run CCT first: every check, every capture, every threat, then the quiet moves.',
      'Habit for positions like this: CCT — every check, every capture, every threat, in that order, before you consider a quiet move.',
    ], plyForVariety));
  }

  // 3 — SLOW DOWN. The position had real decision leverage: the right move
  // mattered here more than it does on an ordinary move. The app has always
  // KNOWN this (`criticalityScan` computes it) and never said it.
  // A METHOD BEAT IS A CORRECTION, SO IT NEEDS SOMETHING TO CORRECT (David
  // 2026-09-16: "If they make the correct move this phrase shouldn't fire").
  // He said it of the opponent-threat beat, which is already safe — the
  // attributor returns nothing on an unflagged move, so `ignoredThreat` cannot
  // be true when the student played well. SLOW-DOWN had no such guard: it gated
  // purely on the MOMENT's tier, so finding the only move in a critical
  // position still earned "this was the moment to slow down" — a correction the
  // student earned the right not to hear, the same family as never telling them
  // to find a move they played. The moment being critical is what makes the
  // lesson worth teaching; the slip is what makes it theirs.
  // NULL IS "UNKNOWN", NOT "ZERO". Only a KNOWN small cost means they found it;
  // an ungraded ply must not silence the beat, because absent data never mutes
  // the coach (the same rule the cold-start prior follows).
  const foundIt = s.cpLossCp !== null && s.cpLossCp < SLIP_CP;
  // ONLY-MOVE FIRES EITHER WAY (David 2026-09-16: "The slow down beat can fire
  // at a critical moment. When there is only one move that holds equality").
  // Recognising a position where exactly one move holds IS the lesson, and it
  // is worth teaching to the student who found it as much as to the one who
  // did not — that is the skill, not the recovery. Every OTHER tier still needs
  // a real slip, because "you should have slowed down" on a move they played
  // well is a correction they did not earn.
  // THEIR RECORD CAN OVERRIDE "they found it". A position of the shape this
  // student keeps misstepping in is worth naming even when they got this one
  // right — that is the warning David asked for, and it is why found-it alone
  // must not decide.
  //
  // THE OVERRIDE READS `=== 'open'` STRICTLY, NOT `habitIsOwed`, AND THAT IS
  // DELIBERATE — do not "simplify" it to the helper. The two answer different
  // questions. `habitIsOwed` asks "should the coach teach this habit at all",
  // where UNKNOWN must read as yes (a cold student never meets a mute coach).
  // This asks "does this student's own record justify warning someone who
  // played the move WELL" — and that needs positive evidence. Through the
  // helper, a brand-new user with no weakness data at all would be told "this
  // was the moment to slow down" on the critical move they just found, which is
  // precisely the correction David said they had not earned.
  if (s.tier === 'only-move' && habitIsOwed(need, 'slow-down')) {
    // FOUND IT → name the moment, never scold. Telling someone who solved it
    // that they should have spent longer is the wrong sentence for the same
    // computed fact; what they need is to recognise the shape next time.
    return claim('slow-down', foundIt
      ? pick([
        'Worth marking this one: only one move held here, and you found it. That shape — one move holds, everything else slides — is what to slow down for next time.',
        'That was an only-move position and you solved it. Learn the feel of them: when just one move keeps the balance, it is worth every second you can give it.',
      ], plyForVariety)
      : pick([
        'This was the moment to slow down — positions where one move decides it are worth more time than the ten quiet moves around them.',
        'Worth noticing for next time: this position was a fork in the road, and those deserve real thinking time.',
      ], plyForVariety));
  }
  const slowTier = habitIsOwed(need, 'slow-down') && (!foundIt || need['slow-down'] === 'open') && (s.tier === 'critical'
    || (need['slow-down'] === 'open' && (s.tier === 'blunder' || s.tier === 'swing')));
  if (slowTier) {
    return claim('slow-down', pick([
      'This was the moment to slow down — positions where one move decides it are worth more time than the ten quiet moves around them.',
      'Worth noticing for next time: this position was a fork in the road, and those deserve real thinking time.',
    ], plyForVariety));
  }

  return null; // empty > generic
}

// ─────────────────────────────────────────────────────────────────────────────
// THE PRESENT-TENSE REGISTER — the same method, taught on a LIVE board.
//
// `methodBeatRead` above is RETROSPECTIVE: it grades a move that was played, so
// it says "the move you wanted was a forcing one". Speaking that on a live board
// is a register violation (CLAUDE.md: review is retrospective, in-game is
// present tense) AND a lie — nothing has been played yet.
//
// This is deliberately the SAME computer, not a second one (David 2026-09-16: "I
// want one unified deciding computer. Merge them if possible"). Same gating
// signals, same ordering, same empty>generic rule; only the tense and the
// direction of the signal change: retrospectively the habit is earned by a
// threat the student PLAYED PAST, prospectively by a threat that is STANDING.
//
// What is NOT here, on purpose: the "slow down, this is a fork in the road"
// beat. `positionFacts` already emits exactly that as its `key-moment` clause
// ("Only one move really holds here — this is the moment to slow down"), so a
// method beat for it would be two sentences making one claim — the pin-and-
// battery duplication the fact selector exists to collapse. When a beat's claim
// is already spoken by a fact, the method beat stays quiet.

/** A piece a habit names — its words ("your knight", "their bishop on b5")
 *  and its square, which the board lights while the habit is said (David
 *  2026-11-05: "If a single square is being named it must also be
 *  highlighted"). */
export interface HabitTarget { words: string; square: string }

export interface LiveMethodSignals {
  /** The engine's move here, SAN — what the method would find. */
  bestSan: string | null;
  /** Is a REAL threat standing against the student right now? From the
   *  must-defend probe, not from re-reading the prose. */
  threatStanding: boolean;
  /** WHAT the threat hits ("your pawn on e5") — the answer to the question the
   *  habit asks. Carried so the habit never asks and walks away (hand walk
   *  2026-09-27: "what is their last move doing?" after f4, with the pawn
   *  threat on e5 said by no other lane — the clause that names a threat
   *  speaks only at a piece's worth). */
  threatTarget?: HabitTarget | null;
  /** Is the student the one to move? You teach the method to the player. */
  isStudentMove: boolean;
  /** Does this position hold a GENUINE choice — several moves worth weighing,
   *  not one obvious recapture? From `buildDeliberation`, which already ran. */
  realChoice?: boolean;
  /** The moment's importance tier. The candidate habit needs it: `realChoice`
   *  alone is TRUE on most middlegame plies, so gating on it made this beat
   *  fire on every single student move (read off a real game walk: ten
   *  consecutive plies, same habit). A habit repeated every move is not a
   *  habit, it is nagging. The choice is worth teaching where the choice
   *  actually decides something. */
  tier?: ImportanceTier;
  /** TRIGGER → SCAN: a loose enemy piece the engine's quiet best move hits
   *  (`looseTrigger`) — "their bishop on b5". The trigger, never the move. */
  looseTarget?: HabitTarget | null;
  /** LOOK AGAIN (batch 2): the plain defence of an attacked piece of yours
   *  that the engine rates far below its best (`methodSignals.naturalDefenceFails`),
   *  with the line that refutes it. */
  defenceFails?: { target: HabitTarget; proof: Proof } | null;
  /** CALCULATE ON YOUR TURN (batch 2): the engine's line opens with three
   *  forcing plies (`methodSignals.forcingLine`) — its proof. */
  forcingLine?: Proof | null;
  /** MARK THE LINE (batch 2): the engine's move is a sacrifice, and the line
   *  that follows is forced or speculative (`methodSignals.markSacrificeLine`). */
  sacrificeLine?: { mark: 'forced' | 'speculative'; proof: Proof } | null;
}

/**
 * The habit to run in THIS position, or null when none is earned.
 *
 * Ordered by teaching value, same as the retrospective register: the opponent's
 * intent first (the most common gap and the most teachable), then the forcing
 * scan when the move that is there is forcing.
 */
/** The three live habits. Each is taught ONCE per game: the 2026-09-24 hand
 *  walk heard "their threat first, your idea second" three times in six moves —
 *  the stems rotate, so a text dedupe never matched. Keyed on the HABIT. */
export type LiveHabit = 'opponent-threat' | 'forcing-scan' | 'loose-trigger' | 'candidates' | 'look-again' | 'calc-now' | 'mark-line';
/** `proof` rides on the habits whose earning fact is a line (batch 2). */
interface LiveMethodBeat { text: string; key: string; habit: LiveHabit; proof?: Proof; /** The squares the habit names — lit while it is said. */ squares: string[] }
/** EVERY HABIT HAS ONE ID (WO-STORY-MATRIX-01 P1-9): the live habits, and the
 *  two the slip question asks after a move. The slip question asked "what did
 *  their last move attack?" under its own `answer-danger` key while the live
 *  beat asked "their threat first, your idea second" under `opponent-threat` —
 *  one habit, two keys, so a Learn game could teach it twice in two wordings
 *  (the thinking steps already filed `answer-danger` under `opponent-threat`). */
export type HabitId = LiveHabit | 'blunder-check' | 'what-it-guarded' | 'slow-down' | 'convert';
/** The say-once claim a caller carries forward in its `alreadySaid` set. */
export function liveHabitKey(habit: HabitId): string { return `method:${habit}`; }
/** The same claim as the spoken-sentence ledger keys it (the one `claimKey`). */
export function habitSaidKey(habit: HabitId): string { return claimKey(liveHabitKey(habit)); }

export function liveMethodBeat(s: LiveMethodSignals, plyForVariety = 0, said?: ReadonlySet<string>): LiveMethodBeat | null {
  if (!s.isStudentMove) return null;
  const owed = (habit: LiveHabit): boolean => !said?.has(liveHabitKey(habit));

  // 0 — LOOK AGAIN (batch 2: "the queen defends, but look again: a fork").
  // A piece of yours is attacked and the plain defence fails to a line the
  // engine found. More specific than the threat habit below, so it goes first:
  // the threat is seen; the habit is checking the answer before playing it.
  if (s.defenceFails && isDecidingMoment(s.tier) && !bestIsMate(s.bestSan) && owed('look-again')) {
    const t = s.defenceFails.target.words;
    return { ...beat('look-again', [
      `Defending ${t} is the natural move — but look again before you play it: the plain defence here runs into something.`,
      `${cap(t)} needs help, and the first defence that comes to mind fails. Look again: check what their reply does to it.`,
      `Look again before you guard ${t}: the obvious defence loses to a line of theirs. Check the answer before you play it.`,
    ], plyForVariety), proof: s.defenceFails.proof, squares: [s.defenceFails.target.square] };
  }

  // 1 — THREAT IDENTIFICATION AS A HABIT. The board already names the threat
  // elsewhere in the briefing; this names the ROUTINE that finds it unprompted
  // next time, which is the thing the app was not teaching at all.
  // …unless the student has mate: "their threat first, your idea second" was
  // said with Qxd6# on the board (hand walk 1200). Mate answers every threat.
  const mateOnBoard = (s.bestSan ?? '').endsWith('#');
  // THE QUESTION GOES OUT WITH ITS ANSWER (OS-1 g3 15.c5: "Run the question
  // now — what are they threatening?" and the threat on b4 never named).
  // With no target to name, the habit stays quiet.
  if (s.threatStanding && s.threatTarget && !mateOnBoard && owed('opponent-threat')) {
    const t = s.threatTarget.words;
    return { ...beat('opponent-threat', [
      `Before you pick a move: what are they threatening? Here they're after ${t} — answer that first.`,
      `Run the question now — what are they threatening? They're after ${t}. Deal with that before your own plan.`,
      `Their threat first, your idea second: right now they're after ${t}.`,
    ], plyForVariety), squares: [s.threatTarget.square] };
  }

  // 2 — THE FORCING SCAN, prospectively. The move that is there is a check or a
  // capture, so name the scan that finds it rather than the move itself.
  //
  // TIER-GATED (WO-TEACH-02 S7). A capture or check is the engine's best on a
  // large share of plies — every recapture — and the scan prompt fired on all
  // of them. It teaches only where the forcing move DECIDES the moment: a
  // critical or only-move position (or one the student can swing). Elsewhere
  // the recapture is obvious and the prompt is nagging.
  if (s.bestSan && /^[^O]*[x+#]/.test(s.bestSan) && isDecidingMoment(s.tier) && owed('forcing-scan')) {
    return beat('forcing-scan', [
      'Start with every check, every capture and every threat here, before you look at anything quiet.',
      'Run CCT first: checks, captures, threats. Something in this position is forcing, and quiet moves can wait.',
      'Scan forcing first: checks, then captures, then the quiet moves — that order is what finds a shot when there is one.',
    ], plyForVariety);
  }

  // 2b — TRIGGER → SCAN. The move that is there is quiet, but it hits a piece of
  // theirs with no defender: the loose piece is the trigger that should start
  // the search. Same deciding-moment gate as the forcing scan.
  if (s.looseTarget && isDecidingMoment(s.tier) && owed('loose-trigger')) {
    const t = s.looseTarget.words;
    return { ...beat('loose-trigger', [
      `Spot the trigger first: ${t} has no defender. A loose piece is where tactics start — look for a move that hits it.`,
      `The trigger here is ${t} — nothing defends it. Loose pieces drop off. Scan for a move that attacks it.`,
      `Before anything else, notice ${t}: undefended. That is the trigger — now find the move that goes after it.`,
    ], plyForVariety), squares: [s.looseTarget.square] };
  }

  // 2c — MARK THE LINE FORCED OR SPECULATIVE (batch 2). The move that is
  // there gives material away; before playing a sacrifice, say which kind of
  // line it is — every reply forced, or real choices for them along the way.
  if (s.sacrificeLine && isDecidingMoment(s.tier) && owed('mark-line')) {
    return { ...beat('mark-line', s.sacrificeLine.mark === 'forced' ? [
      'Before you give material, mark the line: here every reply of theirs is forced, so you can calculate it to the end.',
      'Mark this line forced — they have no real choice at any step, so work it out to the end before you commit.',
    ] : [
      'Mark this line speculative before you give material: they have real choices along the way, so play it only if every landing suits you.',
      'This sacrifice is speculative, not forced — their replies are not the only moves. Know that before you commit.',
    ], plyForVariety), proof: s.sacrificeLine.proof };
  }

  // 2d — CALCULATE ON YOUR TURN, PLAN ON THEIRS (batch 2). The line that is
  // there is checks and captures from the first move: a position to work out
  // concretely now. Once the forcing scan has been taught, this is its pair.
  if (s.forcingLine && isDecidingMoment(s.tier) && !owed('forcing-scan') && owed('calc-now')) {
    return { ...beat('calc-now', [
      'This is a position to calculate, and your own turn is the time for it: work the forcing line out now, and keep the long planning for while they think.',
      'Calculate here, on your move — checks and captures run from the first move. Plans are for their turn.',
    ], plyForVariety), proof: s.forcingLine };
  }

  // 3 — CANDIDATE-MOVE DISCIPLINE. A real choice AND a moment that turns on it.
  // The briefing's `deliberation` clause says WHICH moves are in the running;
  // this teaches the routine of finding them yourself, which is the half the
  // student has to own. It is last because it is the most general of the three,
  // and it is the narrowest-gated for the same reason — see `tier` above.
  if (s.realChoice && isDecidingMoment(s.tier) && owed('candidates')) {
    return beat('candidates', [
      'Name your candidates before you calculate: two or three moves you would consider, then compare them. Picking first and checking after is how good moves get missed.',
      'Two or three candidate moves, written down in your head, before any calculation — then work out which one holds up.',
      'The discipline here is listing the options first. Decide what the candidates are, then spend your thinking on comparing them.',
    ], plyForVariety);
  }

  return null; // empty > generic
}

function bestIsMate(bestSan: string | null): boolean { return (bestSan ?? '').endsWith('#'); }
function cap(x: string): string { return openSentence(x); }

function beat(habit: LiveHabit, stems: string[], ply: number): LiveMethodBeat {
  return { text: pick(stems, ply), key: liveHabitKey(habit), habit, squares: [] };
}

/** Text-only form (no say-once) — kept for callers that do not carry a set. */
export function liveMethodBeatFor(s: LiveMethodSignals, plyForVariety = 0, said?: ReadonlySet<string>): string | null {
  return liveMethodBeat(s, plyForVariety, said)?.text ?? null;
}

/** THE HABIT A CANDIDATE-MOVE MISS CLOSES ON — the retrospective form of the
 *  live candidates beat, one fixed sentence. */
export const CANDIDATES_HABIT = 'The habit that catches this: name two or three candidate moves before you pick one, then compare them.';

/**
 * THE HABIT EVERY CORRECTION CLOSES ON (David 2026-11-18: "the same habit
 * phrase every time" — repetition is how a habit is built). The method beat's
 * own order — their threat played past, the slip's question, the forcing scan
 * when the move that was there was forcing — and when none of those names the
 * miss, the move was a choice weighed badly: name the candidates first.
 *
 * TOTAL, so no correction ends without its habit (the Learn preview of
 * 2026-11-18: one habit on sixteen corrections — the slip question fired only
 * when a piece was lost). FIXED WORDS (the first stem, never rotated) and NO
 * say-once: the same miss closes on the same sentence every time. The record
 * still decides whether the habit is owed; a correction already passed the
 * student's error bar, so the forcing scan is owed at any cost here.
 */
/** THE HABIT THAT CLOSES A BOARD READ (WO-DANYA-READS-01 group 9, David
 *  2026-11-18). A correction ends on its habit (`correctionHabit`); a read of
 *  the board closes on the forcing scan when a shot is there for the student.
 *  One fixed line (repetition builds the habit). A quiet board gets none —
 *  empty beats generic. Their threat closes on the live beat that names it
 *  (`liveMethodBeat` 'opponent-threat'), never a nameless habit line here; and
 *  "spend your clock on positions like this" is never said (David 2026-11-19:
 *  removed — clock advice is filler, it teaches nothing about the board). */
export type ReadHabitId = 'forcing-scan' | 'quiet-shot';
export const READ_HABIT: Readonly<Record<ReadHabitId, string>> = {
  'forcing-scan': 'Habit for positions like this: CCT — every check, every capture, every threat, in that order, before you consider a quiet move.',
  'quiet-shot': 'Habit for positions like this: when no check or capture works, look for the quiet move that makes a threat they cannot meet.',
};
/** THE HABIT IS CHOSEN FOR THE BOARD'S POINT (puzzle reads 2026-11-20: CCT
 *  closed 29 of 29 reads, quiet moves included): a forcing best move closes
 *  on CCT, a quiet one on the quiet threat. */
export function readHabit(s: {
  /** A tactic on the board for the student, to play now. */
  studentShot: boolean;
  /** REQUIRED: the best move checks or captures (null when unread). */
  bestForcing: boolean | null;
}): { habit: ReadHabitId; text: string } | null {
  if (!s.studentShot) return null;
  const habit: ReadHabitId = s.bestForcing === false ? 'quiet-shot' : 'forcing-scan';
  return { habit, text: READ_HABIT[habit] };
}

export function correctionHabit(s: {
  bestSan: string | null;
  cpLossCp: number;
  /** The fundamentals attributor found a threat played past. */
  ignoredThreat: boolean;
  /** REQUIRED — the slip read, or null when the surface has none. */
  slip: SlipRead | null;
  /** REQUIRED — the move ALLOWED something (the error computer named what
   *  their reply does), as against only missing a better move. A move that
   *  allowed a threat or an x-ray with no piece lost is caught by the blunder
   *  check — their checks, captures and threats once it lands — never by the
   *  candidate list (the Learn preview of 2026-11-18: 31…f5 let Qb7 threaten
   *  mate and closed on "name two or three candidate moves"). */
  allowed: boolean;
  /** REQUIRED — this student's habit standing (`habitNeedFrom`, the same one
   *  Review reads): a habit their record says they have is not taught again. */
  habitNeed: HabitNeed;
}): { habit: MethodHabit; text: string } | null {
  // The method beat's own order: their threat played past first, then the
  // slip's question. A move that allowed something with no piece lost is the
  // blunder check; only a move that MISSED something reads the forcing scan or
  // the candidates.
  const read = methodBeatRead({
    tier: 'swing', cpLossCp: s.cpLossCp, bestSan: s.allowed ? null : s.bestSan, ignoredThreat: s.ignoredThreat,
    isStudentMove: true, habitNeed: s.habitNeed, slip: s.slip,
  }, 0);
  if (read) return read;
  // The fallbacks are habits too: owed unless the record says they are held.
  if (s.allowed) return habitIsOwed(s.habitNeed, 'blunder-check') ? { habit: 'blunder-check', text: BLUNDER_CHECK_QUESTION } : null;
  return habitIsOwed(s.habitNeed, 'candidates') ? { habit: 'candidates', text: CANDIDATES_HABIT } : null;
}
