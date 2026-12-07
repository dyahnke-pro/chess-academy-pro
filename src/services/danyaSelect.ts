// WHAT HE WOULD SAY AT THIS MOVE (WO-DANYA-SELECT, 2026-12-06).
//
// The composer used to decide what speaks by its order (the pinned steps, what
// touches the move, the stakes) behind the fitted kind bar. Measured on the
// transcript gold (5 of his games, 133 moves, his ideas in our words at exact
// boards, `data/danya-gold-transcript/`): the lines that order kept were his
// idea about 1 time in 14, and whether today's composer said a fact did not
// predict whether he says it at all (the same 7% either way).
//
// What DOES tell his facts from the rest, measured held out by video:
//   • the fact is ABOUT THE MOVE JUST PLAYED — it names a square the move came
//     from or landed on (his rate 2–3× the rest);
//   • it is the mover's side he is coaching (his own moves get more words than
//     the opponent's);
//   • it is NEW — the same computer did not say the same kind of thing on the
//     move before (a standing read repeated every move is the noise);
//   • and, behind those, which computer and which idea it is.
// What did NOT help, held out: the board's own context (a capture, a check,
// the eval swing, how real the choice was, the phase, the stakes band) — it
// fitted the four training games and lost on the fifth.
//
// So the selector is a small fitted table (`src/data/danya-select.json`, from
// `scripts/danya-gold/fit-select.py`): a logistic score over those named
// features, deterministic, no model at runtime. A move keeps its best facts by
// that score, at most `k` of them (more on the mover's own move), and none
// below the bar. It runs where the fitted kind bar ran (`handedToVoice`), so
// every hold after it — the same idea, the voice's refusal, already said —
// still applies. ONE FLAG chooses it (`COMPOSER_SELECT`); the old order path
// stays selectable until a refit on more of his games.

import table from '../data/danya-select.json';
import reviewTable from '../data/danya-select-review.json';

/** Which door picks what speaks: the fitted selector, or the old bar. */
export type ComposerSelect = 'danya' | 'order';

/** THE ONE FLAG. `order` restores the fitted kind bar and the order alone. */
export const COMPOSER_SELECT: ComposerSelect = 'danya';
let selectOverride: ComposerSelect | null = null;
/** The door in use: the flag, unless a measure test pins the other path. */
export function composerSelect(): ComposerSelect { return selectOverride ?? COMPOSER_SELECT; }
/** Measure tests only: run the old path, or the selector, on the same facts. */
export function setComposerSelectForTests(v: ComposerSelect | null): void { selectOverride = v; }

/** REVIEW'S DOOR (WO-DANYA-COMPOSER2, 2026-12-07): Review is fitted on his
 *  post-game review talk only (`danya-select-review.json`), never on his live
 *  commentary — play and review are separate registers. It stays on the old
 *  door until David chooses: Review is the deep dive ("every job"), and the
 *  fitted pick says far less (measured in docs/danya-build/README.md). */
export const REVIEW_SELECT: ComposerSelect = 'order';
let reviewOverride: ComposerSelect | null = null;
export function reviewSelect(): ComposerSelect { return reviewOverride ?? REVIEW_SELECT; }
export function setReviewSelectForTests(v: ComposerSelect | null): void { reviewOverride = v; }
/** The surfaces the selector has a table for. */
export type SelectSurface = 'lesson' | 'review';

/** The fields of a fact the selector reads — a ThoughtFact has them all. */
export interface SelectableFact {
  computer: string;
  idea: string;
  step: string;
  source: string;
  group: string;
  squares: readonly string[];
  text: string;
}

interface SelectTable {
  bias: number;
  w: Record<string, number>;
  bar: number;
  kOwn: number;
  kTheirs: number;
}
const SHIPPED: Record<SelectSurface, SelectTable> = { lesson: table as unknown as SelectTable, review: reviewTable as unknown as SelectTable };
const TABLES: Record<SelectSurface, SelectTable> = { ...SHIPPED };
/** Measure tests only: score with a table fitted without this game (held
 *  out by video); null restores the shipped table. */
export function setDanyaSelectTableForTests(t: SelectTable | null, surface: SelectSurface = 'lesson'): void { TABLES[surface] = t ?? SHIPPED[surface]; }
export type { SelectTable };

const SQUARE = /[a-h][1-8]/g;

/** Is this move the student's own? Read off the move facts' step. */
export function ownMove(facts: readonly SelectableFact[]): boolean {
  let yours = 0;
  let theirs = 0;
  for (const f of facts) {
    if (f.group !== 'move') continue;
    if (f.step === 'yours') yours += 1;
    else if (f.step === 'theirs') theirs += 1;
  }
  return yours > 0 && yours >= theirs;
}

/** The kind of thing a fact says, for the move-to-move novelty read. */
export function selectKey(f: Pick<SelectableFact, 'computer' | 'idea'>): string {
  return `${f.computer}|${f.idea}`;
}

/** The selector's named features of one fact — the fitter mirrors this. */
export function selectorFeatures(
  f: SelectableFact,
  moveSquares: ReadonlySet<string> | null,
  own: boolean,
  lastMove: ReadonlySet<string> | null,
  /** How often he says a fact of this kind (`danyaPass.passRate`); null where
   *  the caller has no handover (a table fitted before it). */
  kindRate: number | null = null,
): string[] {
  const sq = new Set<string>([...f.squares, ...(f.text.match(SQUARE) ?? [])]);
  let about = 0;
  if (moveSquares) for (const s of sq) if (moveSquares.has(s)) { about = 1; break; }
  const novel = lastMove && lastMove.has(selectKey(f)) ? 0 : 1;
  const o = own ? '1' : '0';
  return [
    `c:${f.computer}`, `i:${f.idea}`, `s:${f.step}`, `src:${f.source}`, `o:${o}`, `a:${about}`, `n:${novel}`,
    `co:${f.computer}|${o}`, `io:${f.idea}|${o}`, `ca:${f.computer}|${about}`, `ia:${f.idea}|${about}`,
    `cn:${f.computer}|${novel}`,
    ...(kindRate === null ? [] : [`kr:${Math.min(Math.floor(kindRate * 20), 6)}`]),
  ];
}

/** How likely he says this fact at this move, 0–1. */
export function danyaScore(features: readonly string[], surface: SelectSurface = 'lesson'): number {
  const t = TABLES[surface];
  let z = t.bias;
  for (const k of features) z += t.w[k] ?? 0;
  return 1 / (1 + Math.exp(-z));
}

/** THE PICK: which of a move's facts he would say. Returns the kept facts in
 *  their given order (the composer orders them) and the rest. `lastMove` is
 *  what the move before said (`selectKey`s), null on a lesson's first move. */
export function danyaPick<F extends SelectableFact>(
  facts: readonly F[],
  moveSquares: ReadonlySet<string> | null,
  lastMove: ReadonlySet<string> | null,
  surface: SelectSurface = 'lesson',
  kindRates: ReadonlyMap<F, number> | null = null,
): { kept: F[]; held: F[]; scores: Map<F, number> } {
  const own = ownMove(facts);
  const table = TABLES[surface];
  const scores = new Map<F, number>();
  for (const f of facts) scores.set(f, danyaScore(selectorFeatures(f, moveSquares, own, lastMove, kindRates?.get(f) ?? null), surface));
  const k = own ? table.kOwn : table.kTheirs;
  const ranked = facts
    .map((f, i) => ({ f, i, p: scores.get(f) ?? 0 }))
    .filter(({ f }) => f.text.trim().length > 0)
    .sort((a, b) => (b.p - a.p) || (a.i - b.i));
  const chosen = new Set<F>(ranked.filter(({ p }) => p >= table.bar).slice(0, k).map(({ f }) => f));
  return { kept: facts.filter((f) => chosen.has(f)), held: facts.filter((f) => !chosen.has(f)), scores };
}

/** WHAT THE MOVE BEFORE SAID, per lesson/review memory object: the novelty
 *  read needs the previous move's facts, and the memory is the one object a
 *  surface carries across its moves. */
const LAST_MOVE = new WeakMap<object, Set<string>>();
export function lastMoveOf(memory: object | null): ReadonlySet<string> | null {
  return memory ? LAST_MOVE.get(memory) ?? null : null;
}
export function rememberMove(memory: object | null, facts: readonly SelectableFact[]): void {
  if (memory) LAST_MOVE.set(memory, new Set(facts.map(selectKey)));
}
