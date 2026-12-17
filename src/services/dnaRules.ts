// dnaRules — THE CODE-SIDE DNA VOICE RULES that need no context (David
// 2026-10-07: "All narrations everywhere need to pass through this. On the code
// side, not the llm side"). ONE source for the two doors:
//   • `voicePackage.buildVoicePackage` (Learn, Review, lessons) — which adds the
//     context rules: say-once, the claim ledger, board-truth grading;
//   • `voiceService.speakInternal` — the chokepoint EVERY spoken line passes,
//     so no surface can speak around them.
// docs/DNA-outline.md. Leaf module: its one import is the leaf sentence
// opener, so the voice service can hold it without pulling the coach into its
// graph.

/** A sentence the DNA refuses outright, and why. */
export const DNA_REFUSE: ReadonlyArray<{ re: RegExp; why: string }> = [
  // Sentence-OPENING praise only: "the only good move here" is teaching.
  { re: /(?:^|[.!?]\s+)(?:great|nice|good|excellent|brilliant|well)\s+(?:move|job|find|done|play|shot)\b|\bwell done\b|\bgood job\b|(?:^|[.!?]\s+)(?:excellent|correct|great|nice|perfect)[!.]/i, why: 'dna: praise' },
  { re: /\b(?:tap|click|press)\s+(?:the|a|on)\b|\b(?:button|menu)\b/i, why: 'dna: interface talk' },
];

/** EARNED PRAISE (David 2026-10-18: "Praise!") — the ONE carve-out from the
 *  praise rule: said only when a Learn burst fires (a decision, an only move,
 *  a save, a punish), then followed by the why. The DNA lets EXACTLY these
 *  sentences through, so no other producer can praise by accident — a new
 *  line has to be added here, on purpose. Rotated by the ply, escalated by the
 *  streak (never Math.random). */
type PraiseKind = 'decision' | 'onlyMove' | 'saved' | 'punished';
const EARNED_PRAISE: Readonly<Record<PraiseKind, readonly string[]>> = {
  decision: ["That's the one.", 'There it is.', 'Exactly right.', 'Well found.'],
  onlyMove: ['The only move — and you found it.', 'Only one move held, and you played it.'],
  saved: ['Good defence.', 'Threat met.'],
  punished: ['You made them pay.', 'Punished.'],
};
export function isPraiseKind(k: string | null | undefined): k is PraiseKind {
  return !!k && Object.prototype.hasOwnProperty.call(EARNED_PRAISE, k);
}
const STREAK_WORDS = ['three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** "That's three in a row." — the streak's own praise, three and up. */
const STREAK_PRAISE: readonly string[] = STREAK_WORDS.map((w) => `That's ${w} in a row.`);

export function earnedPraise(kind: PraiseKind, streak: number, rot: number): string {
  if (streak >= 3) return STREAK_PRAISE[Math.min(streak - 3, STREAK_PRAISE.length - 1)];
  const stems = EARNED_PRAISE[kind];
  return stems[((rot % stems.length) + stems.length) % stems.length];
}

/** THE MOVE THE STUDENT FOUND, AFFIRMED WITH ITS REASON — the ONE table,
 *  rotated (OS-11 smaller sets: the database affirmation and the held move's
 *  reveal each had one unrotated stem; "That was the move here — it …" was
 *  heard seven times in one game). Never bare: the reason rides every stem.
 *
 *  THE STEM NAMES THE MOVE IT AFFIRMS (prod Learn walk 2026-10-29). "That was
 *  the move" and "You found it" pointed at whatever the turn said just before:
 *  "Queen to c5? … you give up a bishop for a pawn. That is the move this
 *  position asks for — it forks the king on h2 and the pawn on a3" (the fork
 *  was the bishop's, the move played), and "After their king to g3, exactly one
 *  move limits the damage. You found it — it forks the king on h2" (the count
 *  is about the NEXT move). Every stem says it is the move the student
 *  PLAYED — past tense, "you" — and none names it: they just played it and saw
 *  it land (David 2026-11-09: "We also don't need to hear 'your f-pawn takes
 *  on e6' — the user knows that, they see it play out"). */
const AFFIRM_STEMS: readonly string[] = [
  'You played a strong move here',
  'Your move does the job here',
  'You chose well here',
  'Your move works here',
];
// NEVER "THE ONE" (Learn prod audit 2026-11-09, the second game's 18…Rxh7):
// "The move you played was the one here" was said on the same turn as
// "Another move was worth the same here". No caller of the affirm proves the
// move was the only good one — a strong players' choice and the held move are
// strong, not unique — so no stem claims it ("the one", "the move this
// position asks for", "you found the move"). An only move is said by the
// only-move computer, with its proof.
export function affirmMove(why: string, key: number): string {
  return `${AFFIRM_STEMS[Math.abs(Math.trunc(key)) % AFFIRM_STEMS.length]} — it ${why}.`;
}

/** PROCESS PRAISE (COACH-PERSONA §5, David 2026-12-17): earned praise names
 *  WHAT the student did right — the step of the thought process that found
 *  the move — never the person (Mueller & Dweck 1998: process praise builds
 *  persistence; person praise makes a setback a verdict). Said only where a
 *  computer proves the process (`processPraise`); else the plain earned praise. */
export type ProcessKind = 'checked-threat' | 'compared' | 'punished';
export const PROCESS_PRAISE: Readonly<Record<ProcessKind, readonly string[]>> = {
  'checked-threat': ['You checked their threat first, and that is what found this move.', 'Their threat came first in your thinking, and this move answers it.'],
  compared: ['You compared the candidates instead of playing the first move you saw.', 'Weighing the candidates found the move that works here.'],
  punished: ['You asked what their move gave away, and took it.', 'You looked at what their move left behind, and made them pay.'],
};
export function processPraiseLine(kind: ProcessKind, rot: number): string {
  const stems = PROCESS_PRAISE[kind];
  return stems[((rot % stems.length) + stems.length) % stems.length];
}

const PRAISE_ALLOWED = new Set<string>([...Object.values(EARNED_PRAISE).flat(), ...STREAK_PRAISE, ...Object.values(PROCESS_PRAISE).flat()]);

/** DNA rule 7 — no move-number prefixes ("12.Nf3" is read "twelve"). A
 *  rephrase, never a drop: the move stays, the number goes. */
export function stripMoveNumbers(text: string): string {
  // A COUNT IS NOT A MOVE NUMBER: "a forced mate in 3. Ng5, Be8…" lost its
  // 3 here (hard walk 2026-10-10). A number after "in / of / by / than" is a
  // count ending a sentence, never a move-number prefix.
  return text.replace(/(?<![\w.])(?<!\b(?:in|of|by|than|about|over|under)\s)\d{1,3}\s?(?:\.\.\.|…|\.)\s?(?=(?:[NBRQK][a-h1-8x]|O-O|[a-h][1-8x]))/g, (m) => (/(?:\.\.\.|…)/.test(m) ? '…' : ''));
}

interface DnaPassResult { text: string; refused: string[] }

/** The context-free DNA pass over a line about to be spoken: move numbers
 *  rephrased away, and a sentence of praise or interface talk cut — the
 *  sentence, never the line, so the teaching beside it still speaks.
 *  `kid`: the kids contract allows milestone praise and tells a child what to
 *  tap, so only the move-number rule runs. `verbatim`: a passage the student
 *  asked to hear read (a book quote) is read as written. */
export function dnaPass(text: string, opts: { kid?: boolean; verbatim?: boolean } = {}): DnaPassResult {
  if (opts.verbatim) return { text, refused: [] };
  const stripped = stripMoveNumbers(text);
  if (opts.kid) return { text: stripped, refused: [] };
  const sentences = stripped.split(/(?<=[.!?])\s+/);
  const refused: string[] = [];
  const kept = sentences.filter((s) => {
    const hit = PRAISE_ALLOWED.has(s.trim()) ? undefined : DNA_REFUSE.find((r) => r.re.test(s));
    if (hit) refused.push(hit.why);
    return !hit;
  });
  return { text: kept.join(' ').trim(), refused };
}
