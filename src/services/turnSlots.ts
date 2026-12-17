// THE PERSONA'S SLOTS (fix A, docs/danya-build/PLAN-WHY-DECIDER.md;
// COACH-PERSONA.md §3–§4). A turn is not a pile of facts competing alone: it
// has a SHAPE, and each part of the shape is a slot. A slot holds one fact (the
// best by its stakes, ranked inside the slot only — fix B) or a NAMED reason it
// is empty. What fits no slot is held `not-in-slot` (still computed, still
// recorded). The renderer says the filled slots, in order, one to one.
//
//   correction — their move · what your move allowed (cause + line) · the
//                better move's job (held for the Hint) · the habit (by kind)
//   decision   — the move's why · process praise · their move
//   quiet      — the turning point (phase, their plan, only-move) · their move
//
// PURE. No Dexie, no engine.

export type SlotEmpty =
  | 'no-candidate'     // no computer produced a fact for it on this board
  | 'no-prior-move'    // the game has no move of theirs before this one
  | 'held-for-hint'    // computed, said only when the student taps Hint
  | 'faded'            // the record proves the skill (green): quiet by rule
  | 'names-answer'     // every candidate would hand over the answer
  | 'no-why';          // every candidate states a job with no reason

export interface SlotFill {
  text: string | null;
  /** Why the slot is empty (null exactly when it holds text). */
  empty: SlotEmpty | null;
  /** The computer whose fact fills it. */
  computer: string | null;
}

export const filled = (text: string, computer: string): SlotFill => ({ text, empty: null, computer });
export const emptySlot = (why: SlotEmpty): SlotFill => ({ text: null, empty: why, computer: null });

export interface CorrectionSlots {
  theirMove: SlotFill;
  allowed: SlotFill;
  /** Held for the Hint: never part of the spoken correction. */
  betterJob: SlotFill;
  habit: SlotFill;
}
export interface DecisionSlots { why: SlotFill; praise: SlotFill; theirMove: SlotFill }
export interface QuietSlots { turningPoint: SlotFill; theirMove: SlotFill }

export type TurnSlots =
  | { kind: 'correction'; slots: CorrectionSlots }
  | { kind: 'decision'; slots: DecisionSlots }
  | { kind: 'quiet'; slots: QuietSlots };

/** The order each turn kind says its slots in. The correction's better job is
 *  not in it: it waits for the Hint. */
export const SPOKEN_ORDER: { correction: ReadonlyArray<keyof CorrectionSlots>; decision: ReadonlyArray<keyof DecisionSlots>; quiet: ReadonlyArray<keyof QuietSlots> } = {
  correction: ['theirMove', 'allowed', 'habit'],
  decision: ['praise', 'why', 'theirMove'],
  quiet: ['turningPoint', 'theirMove'],
};

/** What the turn says: its filled spoken slots, in order, joined — and
 *  nothing else. */
export function spokenText(t: TurnSlots): string {
  const order = SPOKEN_ORDER[t.kind] as ReadonlyArray<string>;
  const slots = t.slots as unknown as Record<string, SlotFill>;
  return order.map((k) => slots[k]?.text).filter((x): x is string => !!x).join(' ');
}

/** The slot row for the turn's record (fix K): each slot filled or why empty. */
export function slotRow(t: TurnSlots): Record<string, string> {
  const out: Record<string, string> = { kind: t.kind };
  for (const [k, v] of Object.entries(t.slots as unknown as Record<string, SlotFill>)) out[k] = v.text ? `filled:${v.computer ?? '?'}` : `empty:${v.empty}`;
  return out;
}

/** FIX B — stakes rank INSIDE a slot only: the best candidate for one slot. */
export function bestInSlot<T extends { stakes: number }>(candidates: readonly T[]): T | null {
  return candidates.reduce<T | null>((b, c) => (!b || c.stakes > b.stakes ? c : b), null);
}

/** A JOB WITH NO WHY: the better move's reason only names where a piece
 *  goes ("it would head on to b2") — a destination, not what it is for. */
export function bareDestination(text: string): boolean {
  return /^(?:there was a better move here: )?(?:it would |would )?(?:head|go|come|step|move|drop|retreat)(?:s)? (?:on |back )?(?:to )?[a-h][1-8]\.?$/i.test(text.trim());
}
