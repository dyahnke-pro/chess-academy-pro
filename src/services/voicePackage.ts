// voicePackage — the package survives the model's removal.
//
// David 2026-08-08: "We still need to be handing the phrase in a package.
// Deterministically. I think we lost the package when we removed the llm. But
// same rules apply, just now to Google voice."
//
// He is describing a real regression, and the code admitted it in a comment:
// "Not handed to a model any more — logged." The G0 architecture was
//
//     code computes FACTS → package → phrasing model → voice
//
// and every guard lived on the package: each entry speakable VERBATIM, because
// every fallback path serves the facts raw; instructions travelling separately
// so a directive can never be read aloud; each claim verified against the board
// it was computed from.
//
// Cutting the model out of the live lane cut the package out with it. What
// replaced it was a `??` chain choosing between parallel strings and a
// `lines.join(' ')` straight into TTS, while the old `factLines` array kept
// being assembled purely to be logged. Two different truths for one utterance:
// the log said "Coaching note for the pin on the board: X" and the voice said a
// bare "X". Nothing verified the string that was actually spoken, which is how
// three notes describing another game's board reached him in one Pirc.
//
// So the package comes back and the RENDERER changes, not the contract. The
// model was one possible renderer; `render` below is another, and it is
// deterministic. The rules are unchanged — they now govern what reaches Google
// TTS instead of what reaches the model:
//
//   1. Every entry is spoken verbatim, so every entry must be speakable.
//      Instructions never enter the package. There is no field for them here,
//      which is the point: a directive cannot be read aloud if it cannot be
//      represented.
//   2. Every entry carries the FEN it was computed from and is verified against
//      THAT board before it is allowed into the utterance.
//   3. Order is a declared rank, not the accident of a `??` chain.
//   4. What is spoken and what is logged are the same object. A package that
//      reports something other than what the student heard is worse than no
//      log at all.
import { claimKey } from './claimKey';
import { cutMarksWithWords } from './markAnchors';
import { openSentence } from '../utils/openSentence';
import { closeSentence } from '../utils/thinkPause';
import type { FactProof } from './proof';
import { Chess } from 'chess.js';
import { gradeNarrationText } from './coachAnswerGates';
import { falseConfigurationClaim } from './configurationClaims';
import { claimSentences } from '../utils/claimSentences';
import { DNA_REFUSE, stripMoveNumbers } from './dnaRules';
export { stripMoveNumbers } from './dnaRules';

/** What produced this line. Also its priority — see `RANK`. */
export type VoiceFactKind =
  /** WHY THE MOVE JUST PLAYED WAS BAD — the backward look (`concessionBeat`).
   *
   *  David 2026-08-10: "I want the reason for a bad move to come first then
   *  forward looking to be spoke second" — first among the COMPUTED lanes. The
   *  corpus note still leads everything; this ordering governs what is said
   *  once the corpus has nothing for the position. It fires only when code can
   *  NAME what the student's own move handed over, so it is rare. */
  | 'drawback'
  /** THE MISTAKE CALLOUT — what was just played, why it was wrong, and what
   *  should have been played instead (`inaccuracyCall`).
   *
   *  David 2026-08-10: "Should be number two on the list, right behind the
   *  mistake call out." So the student's own mistake leads the computed lanes
   *  and the COACH's own sits immediately behind it. That order is the whole
   *  point: a student hears their own move judged before they hear anyone
   *  else's, and the coach admitting its blunder lands as the second thing,
   *  not the first. */
  | 'mistake'
  /** The coach's own inaccuracy, owned in the first person, with the
   *  punishment handed over but never named. Number two, right behind. */
  | 'coachMistake'
  /** TEACHING: a masterclass beat or a corpus note. The heart of the coach. */
  | 'note'
  /** An opportunity the detectors proved FOR the student — mate in one, a
   *  hanging enemy piece, a fork that is really there. */
  | 'tactic'
  /** Danger TO the student — a tactic against them, or their own piece
   *  hanging. */
  | 'threat'
  /** BOTH SIDES' PLANS, read off the engine's own line (`lookaheadPlan`).
   *
   *  David 2026-08-09: this "replaces the corpus notes as primary first heard by
   *  user when corpus runs out" — so it sits below
   *  a note authored at this exact board. A computed plan about THIS position
   *  outranks a real note about a DIFFERENT one, which is the reordering he
   *  asked for and is plainly right given that 44.6% of the notes selection
   *  reaches name an opening that never gets to the board they were filed at. */
  | 'plan'
  /** A newly resolved opening name. */
  | 'opening'
  /** The computed read — true of this position by construction. */
  | 'computed'
  /** A positional observation — the filler lane. Speaks only when a turn had
   *  nothing else, and may never displace teaching. */
  | 'observation';

export interface VoiceFact {
  kind: VoiceFactKind;
  /** THE FACT IT CAME FROM (`CoachFact.id`, WO-STORY-MATRIX-01 P1-5), when it
   *  came from one — carried through `kept` and `dropped` untouched, so a door
   *  knows what the package kept by its id, never by its words: the package
   *  trims sentences, and two facts may share words. A line spoken straight
   *  from a sentence (a read-aloud, a review card) has none. */
  factId?: string;
  /** The proof that rides with this fact (proof.ts) — set by the Learn door
   *  from the producer's REQUIRED answer; the Why button reads it. */
  proof?: FactProof;
  /** THE CLAIMS THIS FACT MAKES, as keys computed where the fact is computed —
   *  a tactic is `concept:<type>:<squares>`, a positional idea is its idea key.
   *  The sentence ledger below catches the same WORDS twice; this catches the
   *  same FACT in different words ("You have a back-rank threat: the king on
   *  g8…" / "Their king on g8 has no escape square…", 1200 walk 2026-09-27).
   *  A fact whose claim is already in the game ledger is dropped; a kept fact
   *  writes its claims there. Bookkeeping on keys, never a read of prose (G0). */
  claims?: readonly string[];
  /** A BEAT THAT SPEAKS WHOLE OR NOT AT ALL (prod audit 2026-10-20: the
   *  branch-choice beat lost "You chose the …" as a repeat and its second
   *  sentence, "The Modern is a position built around …", was spoken alone).
   *  When any sentence is cut as already said, the whole fact is dropped. */
  whole?: boolean;
  /** Spoken VERBATIM. If it cannot be said to a student out loud, it does not
   *  belong in a package — put it in the caller's own prompt/log instead. */
  text: string;
  /** The position this claim was computed from. Verification runs against this
   *  board, not against whatever is on screen when the package is rendered —
   *  those differ during an animation, and judging a fact by the wrong board is
   *  the bug this whole file exists to prevent. */
  fen: string;
  /** A second board the claim may be about — review speaks about the move, so
   *  a sentence may describe the board BEFORE it ("the knight on f3 was the
   *  defender"). A sentence survives if it is true on either. */
  altFen?: string;
  /** THE SQUARES THIS FACT IS ABOUT — the board's half of the package.
   *
   *  David 2026-08-10: "It needs to be deterministic, handed in the package."
   *
   *  Rule 1 says every entry must be speakable; this is the same idea pointed at
   *  the board. A mark is drawn because the fact that carries it SURVIVED into
   *  the utterance — by identity, not by scanning the prose for something that
   *  looks like a square. The first attempt at coupling them did exactly that,
   *  `said.includes(square)`, which is a validator on text: it passes on an
   *  accidental substring, fails on a square the sentence names in words, and it
   *  is precisely the shape G0 says to stop writing. Compute the squares where
   *  the claim is computed, hand them over with it, and there is nothing left to
   *  validate.
   *
   *  Marks ride `kept` out of `buildVoicePackage`. A fact that was DROPPED takes
   *  its squares with it, so a refused claim can never be drawn — which is the
   *  whole coupling, in one line, for every lane at once. */
  squares?: readonly string[];
  /** THE LINES THIS FACT SAYS — each the SAN moves it names, in order, played
   *  from the board that line starts on. The board's half of a spoken line,
   *  coupled the same way `squares` is: the producer that computed "you'd love
   *  Nd4, but they answer dxe4" hands the moves over with the sentence, and the
   *  board draws them only if the fact SURVIVED (David 2026-09-29: "Make sure
   *  arrows populate when talking about multiple move lines. I have never seen
   *  any!" → "I'm sure you're missing deeper lines being narrated"). A line
   *  starts on its OWN board: "a5 holds … after b5, Nb6, Nxb6 breaks it"
   *  starts after the student's a5, not on the board on screen. Never scraped
   *  back out of the prose — a bare "f5" in "the f5 outpost" is not a move. */
  lines?: readonly SpokenLine[];
}

/** One spoken line: the moves it names, from the board it starts on. */
export interface SpokenLine {
  fen: string;
  sans: readonly string[];
  /** The line waits for the student's ask (the Show-the-line button): never
   *  drawn while the sentence is said, so Learn hands over no move unasked
   *  (David 2026-12-06: the engine's best line, "with a show the line
   *  button"). Walked with each move's why when tapped. */
  onAsk?: boolean;
}

/** Every square the package is allowed to draw — the squares of the facts that
 *  actually survived, in spoken order, deduplicated.
 *
 *  The board asks the package what it may mark instead of re-deriving it from
 *  the utterance, so voice and board cannot disagree. */
export function markableSquares(pkg: { kept: VoiceFact[] }): string[] {
  const seen = new Set<string>();
  for (const f of pkg.kept) {
    for (const sq of f.squares ?? []) {
      if (/^[a-h][1-8]$/.test(sq)) seen.add(sq);
    }
  }
  return [...seen];
}

/** Priority, high wins. Declared once, here, so no caller re-invents an order.
 *
 *  🔒 THE ORDER IS DAVID'S, VERBATIM (2026-08-09): "Corpus needs to be first.
 *  Then tactics Then gems and then threats." With "Remember I need to hear
 *  those teaching notes! Danya teaching next to me!"
 *
 *  It used to run the other way — `note` ranked DEAD LAST of five, justified in
 *  a comment by the 90/10 rule, which is the rule it got backwards. "90% of
 *  what needs to be said lives within these notes; the other 10% comes from
 *  threat and gem detection" is an argument for teaching ranking FIRST. Paired
 *  with the old 3-fact budget, it meant any turn with a busy detector threw the
 *  teaching away unheard: computed, verified, logged, never spoken.
 *
 *  Rank no longer decides WHETHER a fact is spoken — nothing is dropped for
 *  budget any more — only the ORDER it is spoken in. So this is a statement
 *  about what the student should hear FIRST, and the teaching leads.
 *
 *  `tactic` (an opportunity FOR the student) and `threat` (danger TO them) were
 *  one `alert` kind until this order needed them apart.
 *
 *  Below the four David named, in descending usefulness: the opening
 *  announcement, the computed read, and `observation` — the positional-read
 *  filler, split out from `note` so "your pawn on a2 is isolated" can never
 *  again share a rank with a masterclass beat. */
const RANK: Record<VoiceFactKind, number> = {
  // THE CORPUS NOTE IS ALWAYS FIRST (David 2026-08-10, correcting a reading of
  // his ordering that had put it fifth: "Corpus notes are always first. I was
  // talking about AFTER corpus has ran out and we are on computer
  // narrations"). The 90/10 rule stands untouched — a note authored at this
  // board outranks anything computed about it.
  note: 14,
  // Then the computed lanes, in the order he named: backwards first, then
  // forward, then threat — what your last move cost, what the line does next,
  // the thing coming at you.
  // David 2026-08-10, on where the mistake callout belongs: first among the
  // computed lanes, with the coach's own admission immediately behind it.
  mistake: 13,
  coachMistake: 12,
  drawback: 11,
  plan: 10,
  threat: 8,
  tactic: 7,
  opening: 2,
  computed: 1,
  observation: 0,
};

export interface VoicePackage {
  /** The utterance. '' when nothing survived — silence is a valid answer and
   *  the most common one on a quiet board. */
  spoken: string;
  /** Exactly what `spoken` was built from, in spoken order. Log THIS. */
  kept: VoiceFact[];
  /** What was refused and why, so a silent package is diagnosable. */
  /** `said`: refused because it was already said (a claim, a twin, a
   *  duplicate) — data a decider reads, never the reason's words. */
  dropped: Array<{ fact: VoiceFact; reason: string; said: boolean }>;
}

/** Verify one fact against its own board. Returns the text to speak — possibly
 *  trimmed by the grader — or a reason it may not be spoken at all. */
/** Scaffolding a student must never hear. Prompt blocks, section headers,
 *  control tags, instructions to a model.
 *
 *  Rule 1 of this file says every entry must be speakable, and until 2026-08-08
 *  it said so while enforcing nothing — the package trusted its callers. The
 *  cross-surface scorecard then fed it `formatReadingFacts`, a model-input block
 *  opening "READING FACTS (GROUND TRUTH — Static Exchange Eval…", and the
 *  package passed all 61 of them through to be spoken. That is precisely the
 *  failure `voiceFacts` documents from a prod run: the coach reading its own
 *  directive out loud. A law with no check is a comment. */
/** Sentences that explain the one before them and cannot open an utterance. */
const DEPENDENT = /^(?:Remember —|Here's how:)/;
/** A sentence that points back at the one before it ("One move stops IT before
 *  it lands.", "Spot it before it lands."): when that one was dropped as a
 *  repeat, this one has no referent and goes too (OS-11 #7 — the tails spoke
 *  alone and cut the line playing). */
const ANAPHOR = /\b(?:it|its|them|this|that|these|those)\b/i;
/** A GRADE IS A LEAD-IN (prod Learn 2026-11-18, ply 27: "… Your move was a
 *  mistake." with its reason dropped as already heard). Said with nothing after
 *  it in its own fact, it is a grade with no why — and no why, no grade. */
const BARE_GRADE = /^(?:Your move|Their move|Your \S+|Their \S+) (?:was|is) (?:a blunder|a mistake|imprecise)\.$/;
/** A piece named "the bishop" (no square) points back at the dropped sentence
 *  when that sentence named a bishop (prod Learn audit 2026-11-08: the pin's
 *  lead was a repeat and dropped, and "Moving the bishop would let your rook
 *  take the queen on d3." spoke alone). A "the bishop" with nothing before it
 *  to point at ("You want to walk the bishop round to d5") stands alone. */
function pointsBackAt(s: string, dropped: string): boolean {
  for (const m of s.matchAll(/\bthe (pawn|knight|bishop|rook|queen)\b(?! on [a-h][1-8])/gi)) {
    if (new RegExp(`\\b${m[1]}\\b`, 'i').test(dropped)) return true;
  }
  return false;
}

const NOT_SPEAKABLE: Array<{ re: RegExp; why: string }> = [
  { re: /\n/, why: 'multi-line block, not an utterance' },
  { re: /\[(?:BOARD|VOICE|EVAL|FACT)S?\b/i, why: 'control tag' },
  { re: /\b[A-Z][A-Z0-9]{2,}(?:\s+[A-Z][A-Z0-9]{2,})+/, why: 'shouted header (prompt scaffolding)' },
  // SHOUTED only: prompt scaffolding is capitalised. Case-insensitive, it
  // refused real teaching — "Do not move the pawns in front of your own king"
  // is a fundamental's how-to (review measurement 2026-09-30).
  { re: /\b(?:REQUIRED|GROUND TRUTH|DO NOT|you MUST)\b/, why: 'instruction to a model' },
  { re: /\bNEVER (?:say|invent|repeat)\b/i, why: 'instruction to a model' },
];

/** THE DNA VOICE RULES (docs/DNA-outline.md) — one source, `dnaRules`: the
 *  same rules the voice chokepoint holds for every surface. */
/**
 * A sentence CONDITIONAL on a move ("Na7+? That drops the knight on a7.", "If
 * you play Rxd6, …", "After Bxf7+, …") describes the board AFTER that move, so
 * it is graded there — graded on the current board it reads false and the
 * weighing at a deciding moment was silently cut (scale replay 2026-10-06).
 * Only an explicitly conditional sentence, and the ones after it in the same
 * fact, get the after-board: a present-tense claim still grades on `fen`.
 */
const CONDITION = /^(?:If you play |If they play |After |If )?((?:[NBRQK][a-h]?[1-8]?x?[a-h][1-8]|[a-h](?:x[a-h])?[1-8](?:=[NBRQ])?|O-O(?:-O)?)[+#]?)(?:\?|,|\s|$)/;
function gradeConditional(raw: string, fen: string, tag: string): string {
  const sentences = raw.split(/(?<=[.!?])\s+/);
  let board: string | null = null;
  const out: string[] = [];
  for (const s0 of sentences) {
    const m = s0.match(CONDITION);
    if (m) {
      try { const c = new Chess(fen); if (c.move(m[1])) board = c.fen(); } catch { /* not a move from here */ }
    }
    const here = gradeNarrationText(s0, fen, tag)?.trim() ?? '';
    if (here.length >= s0.trim().length) { out.push(s0); continue; }
    const after = board ? gradeNarrationText(s0, board, tag)?.trim() ?? '' : '';
    out.push(after.length > here.length ? after : here);
  }
  return out.filter(Boolean).join(' ').trim();
}

function verify(fact: VoiceFact): { text: string } | { reason: string } {
  const raw = stripMoveNumbers(fact.text.trim());
  if (!raw) return { reason: 'empty' };

  for (const s of NOT_SPEAKABLE) if (s.re.test(raw)) return { reason: s.why };
  for (const s of DNA_REFUSE) if (s.re.test(raw)) return { reason: s.why };

  // Square-anchored claims: "the knight on f6" when f6 is empty.
  let graded = gradeNarrationText(raw, fact.fen, `voicePackage.${fact.kind}`)?.trim();
  if ((graded ?? '') !== raw) {
    const cond = gradeConditional(raw, fact.fen, `voicePackage.${fact.kind}`);
    if (cond.length > (graded ?? '').length) graded = cond;
  }
  // A fact said WITH a line ("If you play Qd2, …", a concept on the board the
  // line reaches) may be true on a board of that line rather than now — the
  // line is part of the sentence the student hears. Graded there too.
  if ((graded ?? '') !== raw && fact.lines?.length) {
    for (const ln of fact.lines) {
      try {
        const c = new Chess(ln.fen);
        for (const san of ln.sans) {
          if (!c.move(san)) break;
          const g = gradeNarrationText(raw, c.fen(), `voicePackage.${fact.kind}`)?.trim() ?? '';
          if (g.length > (graded ?? '').length) graded = g;
          if (graded === raw) break;
        }
      } catch { /* a line that does not replay grades nothing */ }
      if (graded === raw) break;
    }
  }
  if (fact.altFen && (graded ?? '') !== raw) {
    const alt = gradeNarrationText(raw, fact.altFen, `voicePackage.${fact.kind}`)?.trim();
    if ((alt ?? '').length > (graded ?? '').length) graded = alt;
  }
  if (!graded) return { reason: 'no sentence survived board grading' };

  // Structural claims naming NO square, which the grader above cannot settle:
  // "doubled rooks on the open file" with every rook at home. A note reached by
  // pattern is exactly the kind that asserts a configuration it cannot see.
  const bad = falseConfigurationClaim(graded, fact.fen);
  if (bad && !(fact.altFen && !falseConfigurationClaim(graded, fact.altFen))) return { reason: `board lacks ${bad}` };

  return { text: graded };
}

/**
 * Assemble the utterance. Deterministic: same facts in, same words out.
 *
 * 🔒 NO BUDGET (David 2026-08-09: "No budget on the coach narrations! They
 * should all be free now!!").
 *
 * There used to be a 3-fact cap here, and it was the last thing silently
 * dropping teaching: every fact was computed and verified, then the lowest-
 * ranked ones were thrown away unheard. The justification was that an utterance
 * is one TTS clip and the student waits through it — but the reason to ration
 * was never really time, it was the per-call cost of the model that used to
 * write these lines. That model is gone; the package is assembled in code and
 * handed to Google TTS, which is free at this volume. Nothing is being spent,
 * so nothing needs rationing. It also matches the standing rule that quality is
 * the only metric and cost is never a factor, and David's earlier call on the
 * same trade: "if we cap to three sentences we lose important information about
 * the position."
 *
 * RANK still decides ORDER, which is what makes an uncapped utterance safe: the
 * most important thing is said first, so a student who moves again mid-sentence
 * only ever loses the tail.
 */
/** How much shared opening it takes before two facts are the same observation.
 *
 *  Twenty-four normalised characters is about "theirknightonc3isundefend" — a
 *  subject, a square and a predicate. Shorter than that and a shared opener is
 *  just a shared opener ("watchout"), which two genuinely different warnings
 *  are entitled to. */
const TWIN_PREFIX = 24;

/** Length of the common leading run of two normalised strings. */
function sharedPrefix(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i += 1;
  return i;
}

/** Sentences, for dedupe purposes. Our prose is generated, so a full stop
 *  followed by whitespace is a sentence boundary and nothing else is. */
function sentencesOf(text: string): string[] {
  // The move-question glue lives in the ONE splitter every stripper shares.
  return claimSentences(text);
}

/** The comparison key: letters and digits only, so punctuation and casing
 *  cannot make two identical claims look different. */
const sayKey = (s: string): string => {
  const full = s.toLowerCase().replace(/[^a-z0-9]/g, '');
  // A FRAME IS NOT PART OF THE CLAIM (hand walk 1380, move 25: "Watch out —
  // their rook on f8 pins your bishop…" and the same pin without the frame
  // were spoken back to back, because the prefix twin-check never saw them
  // as one). The key drops a leading "watch out / careful / check" so one
  // claim is one key however it is introduced — never down to nothing.
  // …and a naming frame ("You have a back-rank threat:") and the owner word
  // ("the / their / your king on g8…") are not the claim either — the 1200
  // walk (2026-09-27) heard "You have a back-rank threat: the king on g8 has no
  // escape square…" and then "Their king on g8 has no escape square…".
  const bare = s
    .replace(/^\s*(?:(?:watch out|careful|check|look out|heads up|remember|note)\s*[—–:,.!-]*\s*)+/i, '')
    .replace(/^\s*you (?:have|'ve got|’ve got) an? [\w -]{2,30}?:\s*/i, '')
    .replace(/^\s*(?:the|their|your|my)\s+(?=(?:king|queen|rook|bishop|knight|pawn)\b)/i, 'the ')
    // …nor before a move: "Your c4 kicks their knight…" and "c4 kicks their
    // knight…" were both spoken (Alekhine walk 2026-10-19).
    .replace(/^\s*[Yy]our\s+(?=(?:O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8]))/, '');
  const key = bare.toLowerCase().replace(/[^a-z0-9]/g, '');
  return key.length >= 12 ? key : full;
};

/** The ledger key a claim is said under — the one builder, `claimKey.ts`. */
export { claimKey };

export function buildVoicePackage(
  facts: VoiceFact[],
  /** WHAT THIS TURN HAS ALREADY SAID OUT LOUD.
   *
   *  🔒 ONE FACT, ONE UTTERANCE — ACROSS BOTH PACKAGES (David 2026-08-11:
   *  "Lots of double narrations").
   *
   *  A turn speaks twice by design: an INSTANT package that lands with the
   *  coach's move, and a LATE one that lands when the engine read settles. Two
   *  assemblies, and every dedupe rule below lived inside ONE of them — so a
   *  fact computed by both producers passed both packages and was spoken twice,
   *  eight to twenty seconds apart. His phone transcript has eleven of them in a
   *  twenty-minute game, e.g. at 00:29:16 and again at 00:29:25:
   *
   *    "They want to walk the rook round to d5, by way of d8. You want to walk
   *     the bishop round to d5, by way of e4."
   *
   *  Removing the plan from the instant package fixed ONE duplicated lane. The
   *  board read, the key squares, the line shape and the terminal read all
   *  duplicated the same way, because the two producers read the same board.
   *  Chasing them producer by producer is the bandaid; the turn knowing what it
   *  has already said is the fix, and it holds for lanes not yet written.
   *
   *  Matched SENTENCE by sentence, not fact by fact: the late package's facts
   *  routinely carry one new sentence bolted to one already spoken, and dropping
   *  the whole fact would lose the new half. A fact left with nothing new is
   *  refused outright — and takes its marks with it, per the `squares` coupling.
   *
   *  NOT a validator on prose (G0). Both strings here are this package's own
   *  output — it is comparing what it is about to say against what it already
   *  said, which is bookkeeping, not judgement. */
  alreadySaid?: string,
  /** EVERY PHRASE ALREADY SPOKEN THIS GAME (sentence sayKeys), across all prior
   *  turns and all lanes.
   *
   *  David 2026-09-13: "don't let it repeat phrases … checking every turn for
   *  new and different teaching phrases. Same with all of the other
   *  calculators!!" `alreadySaid` gates repeats within ONE turn (its two
   *  packages); this gates them across the WHOLE game, for every lane at once —
   *  an uncastled king is true for ten plies running and must be said once, not
   *  ten times. The caller owns the set (one per game) and feeds each spoken
   *  package's keys back in via `spokenSentenceKeys`.
   *
   *  Seeded into `seen` but NOT `saidEarlier`: a repeat from an earlier turn is
   *  a 'duplicate', not 'already said this turn' — the two point at different
   *  things when a silent package needs diagnosing. */
  priorKeys?: ReadonlySet<string>,
): VoicePackage {
  const kept: VoiceFact[] = [];
  const dropped: VoicePackage['dropped'] = [];
  const seen = new Set<string>();
  // Kept apart from `seen` ONLY so a refusal can name its cause. A silent
  // package is diagnosable or it is not diagnosable at all, and "duplicate",
  // "same observation, different moral" and "already said this turn" point at
  // three different bugs.
  const saidEarlier = new Set<string>();
  for (const s of sentencesOf(alreadySaid ?? '')) { seen.add(sayKey(s)); saidEarlier.add(sayKey(s)); }
  if (priorKeys) for (const k of priorKeys) seen.add(k);

  // Sort by rank, then by the order the caller supplied — stable, so two facts
  // of the same kind keep the sequence the caller computed them in.
  const ordered = facts
    .map((f, i) => ({ f, i }))
    .sort((a, b) => RANK[b.f.kind] - RANK[a.f.kind] || a.i - b.i);

  // (The `borrowed` corpus tier and the book `fork` offer, and the rule that
  // made borrowed teaching yield to an event on THIS board, went 2026-09-29:
  // no surface produced either kind any more — G8.5.)
  // Whether the fact before this one spoke: a fact that OPENS with a sentence
  // explaining the one before it ("Remember — a fork hits two targets…") speaks
  // only after the fact it explains (P1-6d: Review's `[rule]` tag used to hide
  // that opening from the check, so the rule rode on a tag).
  let lastFactKept = false;
  for (const { f } of ordered) {
    const afterKeptFact = lastFactKept;
    lastFactKept = false;
    if (f.claims?.some((c) => seen.has(claimKey(c)))) { dropped.push({ fact: f, reason: 'claim already said', said: true }); continue; }
    const result = verify(f);
    if ('reason' in result) { dropped.push({ fact: f, reason: result.reason, said: false }); continue; }
    if (f.whole && sentencesOf(result.text).length < sentencesOf(stripMoveNumbers(f.text.trim())).length) { dropped.push({ fact: f, reason: 'part failed board grading', said: false }); continue; }
    // Same sentence from two producers is one sentence to the ear — and the two
    // producers are often the two PACKAGES of one turn, which is why `seen` is
    // seeded above rather than starting empty.
    const fresh: string[] = [];
    const why = new Set<string>();
    // A sentence that EXPLAINS the one before it ("Remember — a pin freezes…",
    // "Here's how: …") never stands alone: when its fact sentence was dropped
    // as a repeat, it goes too (walk 2026-09-30, game 2: the pin definition
    // spoken a move after the pin, on its own).
    let prevKept = false;
    let first = true;
    let prevSentence = '';
    // Added to `seen` only once the fact is kept, so a whole beat that is
    // refused leaves no sentence of its behind.
    const mine = new Set<string>();
    for (const s of sentencesOf(result.text)) {
      const k = sayKey(s);
      const opens = first;
      const afterDrop = !first && !prevKept;
      const before = prevSentence;
      prevSentence = s;
      first = false;
      if (DEPENDENT.test(s) && !(opens ? afterKeptFact : prevKept)) { why.add('duplicate'); continue; }
      if (afterDrop && (ANAPHOR.test(s) || pointsBackAt(s, before))) { why.add('duplicate'); continue; }
      prevKept = false;
      if (seen.has(k) || mine.has(k)) { why.add(saidEarlier.has(k) ? 'already said this turn' : 'duplicate'); continue; }
      const near = [...seen].find((prior) => {
        const n = sharedPrefix(prior, k);
        return n >= TWIN_PREFIX && /[a-h][1-8]/.test(k.slice(0, n));
      });
      if (near) {
        why.add(saidEarlier.has(near) ? 'already said this turn' : 'same observation, different moral');
        continue;
      }
      mine.add(k);
      fresh.push(s);
      prevKept = true;
    }
    while (fresh.length > 0 && BARE_GRADE.test(fresh[fresh.length - 1].trim())) {
      mine.delete(sayKey(fresh.pop() as string));
      why.add('duplicate');
    }
    if (f.whole && why.size > 0) { dropped.push({ fact: f, reason: 'part already said', said: true }); continue; }
    for (const k of mine) seen.add(k);
    if (fresh.length === 0) {
      // Whole-fact refusals report the STRONGEST cause, so a fact that lost one
      // sentence to a twin and one to the earlier package reads as the twin —
      // the within-package collision is the one worth chasing.
      const reason = why.has('same observation, different moral')
        ? 'same observation, different moral'
        : why.has('duplicate') ? 'duplicate' : 'already said this turn';
      dropped.push({ fact: f, reason, said: true });
      continue;
    }
    const key = sayKey(fresh.join(' '));
    // ── THE SAME OBSERVATION, TWICE, WITH DIFFERENT MORALS ────────────────
    // David 2026-08-10: "I think I heard a double sentence." He did, five
    // times in one session:
    //
    //   "Their knight on c3 is undefended — there's something to win here.
    //    Their knight on c3 is undefended — an undefended piece is the seed
    //    of a tactic."
    //
    // Two lanes — the alert and the running commentary — both read the same
    // loose piece off the same board and both said so. Neither is wrong and
    // the exact-match guard above cannot see it, because the sentences differ
    // in their TAILS: the observation is shared, the moral bolted to it is
    // not. To the ear it is a stutter.
    //
    // Matched on the shared leading clause rather than on the whole string,
    // and only when that clause is long enough to be a real observation AND
    // names a square — so it cannot collapse two genuinely different warnings
    // that happen to open "Watch out —".
    seen.add(key);
    for (const c of f.claims ?? []) seen.add(claimKey(c));
    // A TRIMMED FACT KEEPS ONLY THE MARKS ITS WORDS STILL STATE (marks sweep
    // 2026-11-08): a square or a line said only in the sentence that was cut
    // goes with it; one the kept words state, or one the fact describes without
    // naming, stays (`cutMarksWithWords`). It used to drop every line of a
    // trimmed fact and keep every square.
    const keptText = fresh.join(' ');
    const cut = why.size === 0 ? null : cutMarksWithWords(f.text, keptText, { squares: f.squares ?? [], lines: f.lines }, f.fen, null);
    kept.push({ ...f, text: keptText, ...(cut ? { squares: cut.squares, lines: cut.lines?.length ? cut.lines : undefined } : {}) });
    lastFactKept = true;
  }

  // SENTENCE CASE AT THE JOIN. David's 2026-08-08 run: "That takes your pawn.
  // the knight on e4 sits on an outpost…" and "There's a real pin here for you
  // — look for it. the knight on e4 sits…". Each fact is written as a standalone
  // sentence by its own producer, and some start lowercase because they were
  // authored to be spliced mid-sentence. Joined with a space after a full stop,
  // that lowercase reads as a mistake and HEARS as one — the TTS drops its
  // pitch as if continuing a clause.
  //
  // Fixed here rather than in each producer: this is the only place that knows
  // a fact is about to follow a sentence boundary.
  //
  // THE FIRST SENTENCE WAS THE ONE IT NEVER FIXED. The guard read
  // `isFirst || alreadyCapital ? leaveAlone : capitalise`, which exempts
  // exactly the sentence that most needs a capital — the one that opens the
  // utterance. David's log, 20:26:40: "the knight on e4 sits on an outpost no
  // pawn can challenge." leading a whole turn. The position of a sentence has
  // no bearing on whether it starts with a capital; only whether it opens with
  // a move name does.
  const spoken = joinSpoken(kept);
  return { spoken, kept, dropped };
}

/** The sentence-level sayKeys a package actually spoke — what the caller feeds
 *  back into its per-game novelty set so the NEXT turn's package (`priorKeys`)
 *  never repeats any of them. Keyed exactly as the dedupe inside
 *  `buildVoicePackage`, so a key added here is a key that suppresses there. */
export function spokenSentenceKeys(pkg: { kept: VoiceFact[] }): string[] {
  const out: string[] = [];
  for (const f of pkg.kept) {
    for (const s of sentencesOf(f.text)) out.push(sayKey(s));
    for (const c of f.claims ?? []) out.push(claimKey(c));
  }
  return out;
}

/** WHAT A SURFACE ALREADY SAID, AS THE LEDGER KEYS IT — every sentence of
 *  every line, keyed exactly as the dedupe inside `buildVoicePackage`. Review
 *  reads Learn's spoken lines for the same game through it (David 2026-11-18:
 *  Review is the deeper dive and never repeats Learn except deeper). */
export function heardSentenceKeys(lines: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const l of lines) for (const s of sentencesOf(l)) out.add(sayKey(s));
  return out;
}

/** A line with every sentence already heard taken out, the rest kept whole
 *  and in order — the same sentences, the same keys, as the ledger. */
export function withoutHeard(text: string, heard: ReadonlySet<string>): string {
  if (heard.size === 0) return text;
  const kept = sentencesOf(text).filter((s) => !heard.has(sayKey(s)));
  return kept.join(' ').trim();
}

/** One-line summary for the audit stream, built from the SAME object that was
 *  spoken — the property that was missing when the log and the voice diverged. */
export function describeVoicePackage(pkg: VoicePackage): string {
  const kinds = pkg.kept.map((f) => f.kind).join('+') || 'silent';
  // A board-graded drop names its sentence: "no sentence survived" with no text
  // left a live drop impossible to trace (prod audit 2026-10-06).
  const why = pkg.dropped.map((d) => `${d.fact.kind}:${d.reason}${/board grading|board lacks/.test(d.reason) ? ` «${d.fact.text.slice(0, 120)}»` : ''}`).join(', ');
  return why ? `${kinds} (dropped ${why})` : kinds;
}

/** The utterance for a list of kept facts: each a full sentence, capitalised
 *  unless it opens with a move name. Exported so a caller that SELECTS from
 *  `kept` (the Learn door's lead pick) renders exactly as the package does. */
/** The word that opens a sentence because of its computed relation to the one
 *  before it (`thoughtComposer.relationOpeners`): null = no opener. */
export type SentenceOpener = string | null;
export function joinSpoken(kept: readonly VoiceFact[], openers: readonly SentenceOpener[] = []): string {
  const sentence = (t: string): string => {
    // Every line ENDS as a sentence before the join — the 2026-09-24 Learn tape
    // ran "…against king on e1 Your king is still in the centre" together.
    const trimmed = closeSentence(t);
    if (!trimmed) return trimmed;
    // Leave an intentional lowercase opener alone when it is a SAN token
    // ("dxe5 wins a pawn") — capitalising a move name would be wrong.
    if (/^[a-h][1-8x]/.test(trimmed) || /^[KQRBN]x?[a-h][1-8]/.test(trimmed)) return trimmed;
    return openSentence(trimmed);
  };
  return nameOnce(kept.map((f, i) => {
    const t = sentence(f.text);
    const o = openers[i];
    if (!o || !t) return t;
    // A move name stays as written; any other first word goes lower case behind the opener.
    const rest = /^[a-h][1-8x]/.test(t) || /^[KQRBN]x?[a-h][1-8]/.test(t) || /^(I|O-O)/.test(t) ? t : t[0].toLowerCase() + t.slice(1);
    return `${o} ${rest}`;
  }).join(' '));
}

/** THE FULL NAME ONCE (human voice rule 3, David 2026-11-08: "the full name
 *  once, then 'it' / 'the knight' — never the same square three times in one
 *  line"): a piece named with its square ("your knight on f3") is said again
 *  as "your knight" in the same turn. Only the same owner, piece and square:
 *  a different knight keeps its square. */
export function nameOnce(text: string): string {
  // The squares each owner's piece kind has been named on: the square goes
  // only when one piece of that kind has been named (two of their pawns keep
  // theirs). A piece on a square is ONE piece whatever word names it: "the
  // bishop on c5" after "their bishop on c5" is theirs (the lesson tape,
  // 2026-11-19: "The target is the bishop on c5 … Count the attackers and
  // defenders on their bishop on c5"), so "the" takes the owner its square was
  // first named with.
  const squaresOf = new Map<string, Set<string>>();
  const ownerAt = new Map<string, string>();
  // A PIECE SAID TO MOVE IS NAMED AGAIN IN FULL (sicilianClosed 54: "hit your
  // rook on e8. But your …Re7 stops it. … the rook" — after the line moved a
  // rook, "the rook" is any rook): a move of that piece kind ("…Re7", "Rxe8")
  // forgets the squares its kind was named on.
  const LETTER: Record<string, string> = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };
  return text.replace(/\b(your|their|the)\s+(king|queen|rook|bishop|knight|pawn)\s+on\s+([a-h][1-8])\b|(?<![A-Za-z])([KQRBN])[a-h]?[1-8]?x?[a-h][1-8]\b/gi, (whole, owner: string | undefined, piece: string, sq: string, moved: string | undefined, offset: number) => {
    if (moved) {
      const kind = LETTER[moved];
      if (kind) for (const k of [...squaresOf.keys()]) if (k.endsWith(` ${kind}`)) squaresOf.delete(k);
      if (kind) for (const k of [...ownerAt.keys()]) if (k.startsWith(`${kind}@`)) ownerAt.delete(k);
      return whole;
    }
    if (!owner) return whole;
    const said = owner.toLowerCase();
    const p = piece.toLowerCase();
    const first = ownerAt.get(`${p}@${sq}`);
    // "the" before any owner is known for the square: its own kind until one is.
    const whose = said === 'the' ? (first ?? 'the') : said;
    const kind = `${whose} ${p}`;
    const named = squaresOf.get(kind) ?? new Set<string>();
    if (!first) ownerAt.set(`${p}@${sq}`, whose);
    else if (first === 'the' && said !== 'the') {
      // The owner is known now: the square first named with "the" is theirs.
      ownerAt.set(`${p}@${sq}`, whose);
      named.add(sq);
    }
    // A pawn is named by its file, which no other pawn shares, so it is
    // shortened whatever other pawns were named; and a pawn whose square the
    // turn has already said twice in any form ("hits c2 … c2 holds d3") is
    // said by its file too — never the same square a third time (sicilianClosed
    // 56: "…Rxc2 … The worst is the pawn on c2").
    const p0 = p === 'pawn';
    const saidBefore = p0 ? (text.slice(0, offset).match(new RegExp(`\\b${sq}\\b`, 'g'))?.length ?? 0) : 0;
    const again = (!!first && named.has(sq) && (named.size === 1 || p0)) || saidBefore >= 2;
    named.add(sq);
    squaresOf.set(kind, named);
    // A pawn said again keeps its file ("the d-pawn"): a bare "the pawn" is
    // no pawn at all (prod Review 2026-11-21: "Their weak spot you can reach
    // is the pawn", "yours with the pawn, theirs with the pawn").
    if (again && p === 'pawn') return `${owner} ${sq[0]}-${piece}`;
    return again ? `${owner} ${piece}` : whole;
  });
}

/** A spoken line's arrow — one per move, in the order said. */
interface LineArrow {
  from: string;
  to: string;
  /** Whose move it is: the student's own, or the opponent's answer. */
  side: 'student' | 'opponent';
  san: string;
}

/** A kept line, replayed: the board it starts on and one arrow per move. */
interface DrawnLine {
  fen: string;
  arrows: LineArrow[];
}

/** Every LINE the package kept, replayed by chess.js from the board it starts
 *  on. The first move that does not play ends that line — half a line is drawn
 *  rather than a spliced one; a line with no legal first move is dropped. */
export function keptLines(pkg: { kept: readonly VoiceFact[] }, student: 'w' | 'b'): DrawnLine[] {
  const out: DrawnLine[] = [];
  for (const f of pkg.kept) {
    for (const line of f.lines ?? []) {
      if (line.onAsk) continue;
      let board: Chess;
      try { board = new Chess(line.fen); } catch { continue; }
      const arrows: LineArrow[] = [];
      for (const san of line.sans) {
        let mv;
        try { mv = board.move(san); } catch { mv = null; }
        if (!mv) break;
        arrows.push({ from: mv.from, to: mv.to, side: mv.color === student ? 'student' : 'opponent', san: mv.san });
      }
      if (arrows.length > 0) out.push({ fen: line.fen, arrows });
    }
  }
  return out;
}
