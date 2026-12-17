// THE BOARD'S SECOND READ (David 2026-12-17, approved 8:59 AM CT: a try's
// price is spoken only when a second read of the board agrees with it).
//
// Found on mirror video 6 (PmStO-m1Eu4): nine false sentences, one root — a
// try's price ("…g5 is a viable alternative: a little less", "nothing else
// comes close to Qg5: Rxd6 is about two pawns worse", "…Bf6 is the engine's
// own choice") was spoken off ONE engine read. A deeper read of the same
// board had Qg5 as a forced mate, …Bf6 below …Qf6, …e5 above …Rad8. The same
// rule as `lineTrust` (a far claim only when two reads agree), applied to the
// price of a move nobody played.
//
// A second read is a search of the board made APART from the read a computer
// is handed: Review's root search of the board (REVIEW_READ_DEPTH) beside its
// weighing fan, the cost read (COST_REASON_DEPTH) where the app makes it. A
// caller hands its own (`tryLines` `confirm`); a run that holds reads by
// position (the benchmark's deep reads) adds them here. Pure: a map.
import type { WeighRead } from './weighedMoves';

export interface SecondRead {
  /** The depth the read was searched to (0 when not known). */
  depth: number;
  lines: readonly WeighRead[];
}

const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const STORE = new Map<string, SecondRead[]>();

/** Add a read of `fen` made apart from the one its computers are handed. */
export function addSecondRead(fen: string, read: SecondRead): void {
  if (read.lines.length === 0) return;
  const k = key(fen);
  STORE.set(k, [...(STORE.get(k) ?? []), read]);
}

/** Every second read held for `fen`. */
export function secondReadsOf(fen: string): readonly SecondRead[] {
  return STORE.get(key(fen)) ?? [];
}

export function clearSecondReads(): void {
  STORE.clear();
}
