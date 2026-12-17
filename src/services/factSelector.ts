// factSelector — THE COMPUTER THAT DECIDES WHICH FACTS SPEAK, at narration time
// (David 2026-09-16: "we don't make a cut on the code side, the computer that
// ranks the narrations does. At narrations time. If the battery is more
// important than the pin, then the pin stays quiet and the battery pro wins").
//
// WHY THIS EXISTS. The coach already had two value-based deciders and was
// missing the third:
//   • `computeImportance` — does this MOMENT earn voice (position-level).
//   • the need score      — does THIS STUDENT need teaching here (per ply).
//   • …nothing scored an INDIVIDUAL FACT, so once a moment earned voice every
//     fact computed at it spoke. `reviewFacetRank` ordered them and, by its own
//     comment, never changed the set.
//
// The symptom David read back: at one ply the coach said the bishop pins the
// bishop against the queen, AND that the queen and bishop form a battery on the
// same diagonal, AND that the bishop is guarded only by king and queen — four
// readings of ONE geometric configuration, delivered as four findings.
//
// TWO MECHANISMS, NOT ONE. Ranking alone cannot fix that, and it is worth being
// precise about why: ranking gives a total order across UNRELATED facts, but
// between the pin and the battery you do not want an order, you want one of them
// to win BECAUSE THEY ARE THE SAME CLAIM. So:
//   1. SUBSUMPTION — facts whose square sets essentially coincide collapse to
//      the highest-ranked one. This is what makes the battery silence the pin.
//   2. A VALUE BAR — what survives must still be worth saying at this moment.
//
// 🔒 A BAR IS NOT A CAP (G4.5). A cap says "stop after N regardless of worth";
// a bar says "worth ≥ X regardless of count". On a rich position ten facts can
// clear the bar and all ten speak. Never replace the bar with a count.
//
// 🔒 IT IS NOT A SECOND CRITICALITY. The bar is DERIVED from the moment's
// existing importance tier — a critical moment admits nearly everything, a quiet
// teaching moment admits only the high-value facts. It composes the computers we
// have rather than adding a parallel judgement (CLAUDE.md G4.5/importance).
import type { ImportanceTier } from './narrationImportance';
import { facetRank } from './reviewFacetRank';
import type { WeaknessSignal } from './weaknessSignal';
import type { CoachFact } from './coachFact';

/** Why a fact did not speak. Kept for the audit trail — silence is a computed
 *  verdict, so it has to be explainable, never just absent.
 *
 *  The first three are THIS selector's (steps 3–4 of the door). The last two
 *  are the DOOR's own gates, named here so one vocabulary covers every quiet
 *  fact: `'importance'` — the moment was not worth anything on this surface;
 *  `'need'` — this student did not need it here. Until 2026-09-22 both were
 *  emitted as `'below-bar'`, so the `quietBy` distribution the audits read could
 *  not tell a posture bug (importance closing a walk) from a need bug — the
 *  exact two diagnoses the emission exists to separate.
 *
 *  `'unsupported'` (2026-09-23) — a DESCRIPTION of the board that pointed at
 *  none of the squares a teaching point on the same ply named (see
 *  `supportedFacts`). */
export type QuietReason = 'subsumed' | 'below-bar' | 'said-already' | 'importance' | 'need' | 'unsupported' | 'proven'
  /** The BOARD forbids it here (`boardState`): a standing claim on a board in
   *  flux, or anything beside a mate but the mate. */
  | 'in-flux' | 'beside-mate'
  /** Held by the fitted handover bar (`thoughtComposer.handedToVoice`) or Learn's shape. */
  | 'not-his-idea';

export interface QuietFact {
  text: string;
  why: QuietReason;
  /** For 'subsumed', the fact that won the geometry. */
  by?: string;
}

/** The facts that speak, as the objects they came in as — a surface reads
 *  every record off the fact itself, never re-joins it by its words
 *  (WO-STORY-MATRIX-01 P1-5) — and every fact that did not, by its words,
 *  for the decision row. */
interface FactSelection<F extends CoachFact> {
  spoken: F[];
  quiet: QuietFact[];
}

/** How much square overlap counts as "the same claim". Jaccard, not containment:
 *  containment would let a one-square fact ("their bishop on e2 is guarded only
 *  by king and queen") be eaten by ANY multi-square fact that happens to mention
 *  e2, which silences a genuinely different teaching. Jaccard keeps that one and
 *  still collapses the pin against the battery, whose square sets are identical.
 *
 *  Worked, from David's game — pin {g4,e2,d1} vs battery {d1,e2,g4}: 3/3 = 1.00
 *  → collapse. Lone-defender {d7,g4} vs pin: 1/4 = 0.25 → both speak. Royal
 *  guard {e2} vs pin: 1/3 = 0.33 → both speak. */
export const SAME_CLAIM_JACCARD = 0.6;

/** The value bar per moment tier. A moment that matters admits nearly every
 *  computed fact; a quiet one admits only what is worth interrupting calm for.
 *  These are FLOORS on `facetRank`, whose own table runs ~12 (consequence) to
 *  ~100 (principle), plus a weakness boost of ≤30. */
/** 🔒 THE BAR IS A FLOOR, NOT A SHAPER (corrected 2026-09-16, same hour, after
 *  READING the output). The first numbers here ran 40–101 and cut the Alapin
 *  review from 44 narrated plies to SIX — quiet plies land on tier 'none', and a
 *  bar above every rank silences the whole ply. That is precisely the "things
 *  don't get stated, teachings left out" failure David banned, arriving through
 *  the door marked 'importance'.
 *
 *  Two rules that keep it honest:
 *   1. SUBSUMPTION does the real work. Collapsing four readings of one diagonal
 *      is a judgement about DUPLICATION and is always safe. The bar only sweeps
 *      genuine trivia (the `consequence` band at 12, "it nudged the balance your
 *      way"). If the coach still says too much, tighten subsumption first.
 *   2. THE BAR MAY NEVER SILENCE A PLY. Whether a quiet ply speaks at all is the
 *      NEED gate's decision (N2), made from the student's own data. A per-fact
 *      floor must not re-litigate it — so no tier's bar may sit above the lowest
 *      real fact rank, and `none` is not a mute. */
const BAR_BY_TIER: Record<ImportanceTier, number> = {
  mate: 0,          // everything — nothing outranks a forced mate on the board
  'only-move': 0,
  blunder: 0,
  'must-defend': 0,
  critical: 0,
  swing: 0,
  teaching: 20,     // sweeps the consequence-band tail only
  convert: 20,
  none: 20,         // NOT a mute — ply-level silence belongs to the need gate
};

export function barForTier(tier: ImportanceTier): number {
  return BAR_BY_TIER[tier];
}

export function jaccard(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter += 1;
  const union = A.size + B.size - inter;
  return union === 0 ? 0 : inter / union;
}

/**
 * Decide which of a ply's computed facts speak.
 *
 * @param facts    the computed facts, in authoring order — each carries the
 *                 squares it NAMED, coupled from the computer that produced
 *                 it (never scraped from the prose), its kind and its seat
 * @param tier     the moment's importance tier, from `computeImportance`
 * @param signals  this student's weakness spine — raises facts about their holes
 */
/** Everything optional, in ONE object — never as a positional tail.
 *
 *  This was four trailing positional parameters until 2026-09-16, when adding
 *  `alreadySaid` in the middle silently shifted `order` into its slot and every
 *  existing caller kept compiling while passing the wrong thing. A long
 *  positional tail is a trap that springs on the NEXT person; the options
 *  object cannot mis-bind. */
interface FactSelectOptions {
  /** SENTENCES THIS SURFACE HAS ALREADY SPOKEN — suppressed, with a reason.
   *
   *  Subsumption collapses two facts that are one claim about one board.
   *  Say-once collapses ONE fact that is the same claim about a board that has
   *  not changed: "your pawn on d4 and your queen share that file" is true for
   *  as long as the pin geometry stands, so it re-earns its place on every ply
   *  and the student hears it over and over. That is the repetition a real game
   *  walk actually shows — not duplicate geometry (2026-09-16 measurement).
   *
   *  The SURFACE decides what is eligible, because only it knows which of its
   *  clauses are standing context and which are live and urgent — a piece that
   *  is STILL hanging must say so again. This set holds only the sentences it
   *  has judged safe to say once. */
  alreadySaid?: ReadonlySet<string>;
  /** A surface's OWN ranking scale, keyed by FACT ID. `rank` and `bar` travel
   *  together on purpose: a bar is meaningless in a scale it did not come
   *  from, and splitting them is how they end up disagreeing. Omitted → facts
   *  are ranked by their `[tag]` and swept by `barForTier`. */
  order?: { rank: ReadonlyMap<string, number>; bar: number };
  /** The ids of facts the floor never sweeps — the door exempts every
   *  TEACHING point; the floor is for descriptions not worth their breath. */
  exemptFromBar?: ReadonlySet<string>;
}

/** ONE CLAIM = same geometry AND same claim family (B12, 2026-09-22).
 *
 *  Jaccard alone ate a two-square fact whenever a three-square fact of a
 *  DIFFERENT kind happened to contain it (2/3 = 0.67 ≥ 0.6): the loose piece on
 *  e2 vanished under the pin through e2, and the student lost a teaching that
 *  was not a duplicate. A fact's family is its KIND — the computer's own name
 *  for what it claims, coupled at emission: a pin and a battery over one
 *  diagonal are both `tactic`, so the battery eats the pin; the loose piece on
 *  that diagonal is `loose`, a different teaching, and keeps its voice. Silence
 *  must never be a guess, so a caller with no kind on BOTH sides (the Learn
 *  door, which reads one geometry from two seats) collapses on geometry alone,
 *  while a fact with a known family collapses only into its own. */
/** ONE CLAIM FAMILY PER KIND (sweep 2026-11-21: one rule for Review and
 *  Learn). One geometry read from two seats is one claim — a pin, the threat
 *  it makes, the discovery behind it and the opponent's intent on those
 *  squares (Learn walk #26, U6) are the tactic family; every other kind is its
 *  own family (the loose piece on e2 is not the pin through e2, B12). */
const TACTIC_FAMILY: ReadonlySet<string> = new Set(['tactic', 'threat', 'opponent-intent']);
export function claimFamily(kind: string | null | undefined): string | null {
  if (!kind) return null;
  return TACTIC_FAMILY.has(kind) ? 'tactic' : kind;
}

/** THE GRAIN a same-claim test reads at — REQUIRED, because the two are both
 *  right and must never be a second copy:
 *  - `geometry`: two facts read off one board, from any computer or seat —
 *    Jaccard over their squares (G4.5.1), so a one-square teaching is never
 *    eaten by a larger fact that happens to name its square;
 *  - `one-move`: two lines about ONE move's own job (the lesson composer's move
 *    steps, or one idea already compared) — any shared square is one claim in
 *    other words ("guards e5" / "supports the center, guarding e5"). Measured:
 *    reading the composer's move steps at `geometry` grain says "fighting for
 *    the center on d4" and then "your knight bears down on d4" on one move
 *    (decision baseline, 2026-11-21). */
export type ClaimGrain = 'geometry' | 'one-move';

export function sameClaim(
  a: { sq: readonly string[]; family: string | null },
  b: { sq: readonly string[]; family: string | null },
  grain: ClaimGrain,
): boolean {
  if (a.sq.length === 0 || b.sq.length === 0) return false;
  if (grain === 'one-move' ? !a.sq.some((s) => b.sq.includes(s)) : jaccard(a.sq, b.sq) < SAME_CLAIM_JACCARD) return false;
  if (a.family === null && b.family === null) return true;
  return a.family === b.family;
}

export function selectFacts<F extends CoachFact>(
  facts: readonly F[],
  tier: ImportanceTier,
  signals: readonly WeaknessSignal[] = [],
  opts: FactSelectOptions = {},
): FactSelection<F> {
  const { alreadySaid, order, exemptFromBar } = opts;
  const said = alreadySaid ?? new Set<string>();
  const bar = order ? order.bar : barForTier(tier);
  const rankOf = (f: F): number => (order ? (order.rank.get(f.id) ?? 0) : facetRank(f.text, signals));
  const scored = facts.map((f, i) => ({ f, text: f.text, i, rank: rankOf(f), sq: f.squares, family: claimFamily(f.kind), claims: f.claims ?? [] }));
  // Highest rank first; authoring order breaks ties so the result is stable.
  const byRank = [...scored].sort((a, b) => (b.rank - a.rank) || (a.i - b.i));

  const quiet: QuietFact[] = [];
  // GROUP BY GEOMETRY FIRST, then pick each group's winner — rather than letting
  // whichever fact happens to come first claim the geometry. The order matters:
  // a greedy first-wins pass cannot express "the battery beats the pin", because
  // pin and battery carry the SAME tag and therefore the same rank, so the
  // winner would just be whoever the authoring order emitted first (it was the
  // pin — the opposite of the right answer).
  const groups: Array<typeof byRank> = [];
  for (const cand of byRank) {
    // Only facts that actually named squares can coincide. A fact with no
    // coupled squares is never collapsed — we cannot prove it is the same claim,
    // and silence must never be a guess.
    // …OR THE SAME CLAIM IN THE SHARED VOCABULARY: two computers that make one
    // claim say so at emission ("this move presses c2", `moveIdeaClaim`), so a
    // rook that gets in and "hits their pawns on c2 and h2" and the chain base
    // "your rook hits c2" are one hit, whatever their kinds (decision
    // baseline, Sicilian Closed …Re2). The lesson composer folds them the same
    // way (`buildVoicePackage` reads the same claims).
    const g = cand.sq.length > 0
      ? groups.find((grp) => sameClaim(grp[0], cand, 'geometry') || grp.some((x) => x.claims.some((c) => cand.claims.includes(c))))
      : undefined;
    if (g) g.push(cand); else groups.push([cand]);
  }
  const winners: typeof byRank = [];
  for (const grp of groups) {
    // THE TIE-BREAK, and it is a chess judgement, not an accident of ordering:
    // at equal rank the fact describing what the OPPONENT is doing TO the
    // student wins, because that is the one that changes what they must do next.
    // Your own pin is a standing asset; their battery bearing down on your
    // bishop is a question you have to answer. Deliberately scoped to INSIDE a
    // same-claim group: the rank table's bands sit 1–4 apart, so expressing this
    // as a global bonus would vault a tactic over the move's own verdict.
    // Whose it is rides on the fact (`seat`, from the detector's own
    // `beneficiary`), never inferred from the prose.
    const theirs = (x: (typeof grp)[number]): number => Number(x.f.seat === 'opponent');
    const ranked = [...grp].sort((a, b) =>
      (b.rank - a.rank)
      || (theirs(b) - theirs(a))
      || (a.i - b.i));
    const [win, ...rest] = ranked;
    winners.push(win);
    for (const loser of rest) quiet.push({ text: loser.text, why: 'subsumed', by: win.text });
  }
  winners.sort((a, b) => (b.rank - a.rank) || (a.i - b.i));
  // THE BAR, applied after subsumption so a low-ranked duplicate cannot mask a
  // high-ranked original by consuming its slot. Say-once runs alongside it: a
  // sentence already spoken is not worth saying again at any rank.
  const spoken: typeof winners = [];
  for (const w of winners) {
    if (said.has(w.text)) { quiet.push({ text: w.text, why: 'said-already' }); continue; }
    if (w.rank < bar && !exemptFromBar?.has(w.f.id)) { quiet.push({ text: w.text, why: 'below-bar' }); continue; }
    spoken.push(w);
  }
  return { spoken: spoken.map((x) => x.f), quiet };
}

/**
 * TEACHING POINTS FIRST (David 2026-09-23: "board descriptions like 'fights
 * for d5' only speak when they support the teaching point").
 *
 * Runs on what already survived subsumption and the floor. A TEACH fact always
 * speaks. A DESCRIBE fact speaks only when its coupled squares meet a square a
 * teaching fact on the same ply named — that is what "supports" means, and it
 * is judged on coupled squares, never scraped from prose. A description with no
 * coupled squares cannot be shown to support anything, so it goes quiet.
 *
 * On a ply with NO teaching point, NOTHING speaks (WO-TEACH-02, David
 * 2026-09-24: "Everything said needs to teach something. Not state the
 * move."). This used to keep one description as "the move's reason" so a
 * quiet move was never silent — and on a real review that keep-alive was most
 * of what the student heard: "Your pawn on b4 now eyes their pawn on c5", 20
 * of 25 student plies describing, 5 teaching. A quiet stretch is filled by
 * TEACHING computers (the refuted alternative, the principle, the opponent's
 * purpose), never by a description standing in for one.
 *
 * SUPPORT IS NOT REPETITION (Review tape 2026-10-21, 19…f4: "That is the kick
 * a quiet move would have stopped — f4 would hit your bishop on e3 … Their pawn
 * on f4 now eyes your bishop on e3"). A description that relates two or more
 * squares, every one of them named by ONE teaching point, states a relation
 * that point already states — one claim, so it is quiet as `subsumed` by that
 * point — unless it also CLAIMS something the point does not (`claims`: "…eyes
 * their bishop on f4 — nothing guards their bishop on f4" beside a rule that
 * only says the move hits the bishop; the loose piece is its own claim, and the
 * loose count reads it). A one-square description is a PROPERTY of its square
 * (the bad bishop on d3), which a teaching point about the same square may not
 * say at all, so it keeps the support rule. Judged on coupled squares and
 * coupled claims, never prose.
 *
 * This is a ROLE rule, not a cap (G4.5): it never counts. Every teaching point
 * speaks however many there are, and every description that supports one
 * speaks with it.
 */
export function supportedFacts<F extends CoachFact>(
  spoken: readonly F[],
  roleOf: (f: F) => 'teach' | 'describe',
): FactSelection<F> {
  const teach = spoken.filter((f) => roleOf(f) === 'teach');
  const quiet: QuietFact[] = [];
  if (teach.length === 0) {
    for (const f of spoken) quiet.push({ text: f.text, why: 'unsupported' });
    return { spoken: [], quiet };
  }
  const taught = new Set<string>();
  for (const t of teach) for (const sq of t.squares) taught.add(sq);
  const out: F[] = [];
  for (const f of spoken) {
    if (roleOf(f) === 'teach') { out.push(f); continue; }
    const sq = f.squares;
    // What it claims beyond the relation its squares draw (the loose piece a
    // board line ends on) rides on the fact: a description that claims
    // something its teaching point does not is not a restatement of it.
    const own = f.claims;
    const restated = sq.length >= 2
      ? teach.find((k) => sq.every((s) => k.squares.includes(s)) && own.every((c) => k.claims.includes(c)))
      : undefined;
    if (restated) quiet.push({ text: f.text, why: 'subsumed', by: restated.text });
    else if (sq.some((s) => taught.has(s))) out.push(f);
    else quiet.push({ text: f.text, why: 'unsupported' });
  }
  return { spoken: out, quiet };
}
