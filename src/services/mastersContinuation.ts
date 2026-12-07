// MASTERS' CONTINUATIONS — where the opening book ends, recent master games go
// on. The book (`openings-masters-db.json`) stops about fifteen plies into the
// popular lines; TWIC games between players both rated 2500 or more carry on to
// move 15 (`scripts/theory/build-continuations.mjs` counts the move played at
// every position the book lacks). Theory reads a book position first and this
// table second, so "the masters' plan" and "the usual reply" keep speaking where
// the book is silent. Every move is one a rated master played in a real game
// (G3); the table is read synchronously once it is in memory, never fetched by a
// reader.
import { loadDataJson } from './dataFile';
import type { LocalDbMove } from './masterPlayLookup';

export const CONTINUATIONS_URL = '/data/masters-continuations.json';
/** THE EXPLORER BOOK (`scripts/theory/fetch-explorer-book.mjs`): the live
 *  masters explorer's own counts at positions the lines the app teaches reach
 *  past the book and the TWIC table, plus each move's master games through
 *  2005 and since 2016 (`trend`), the counts `openingTheory` reads to say a
 *  line has grown or faded. Read after the TWIC table. */
export const EXPLORER_BOOK_URL = '/data/masters-explorer-book.json';

type Table = Record<string, LocalDbMove[]>;
/** Per position: SAN → [master games through 2005, master games since 2016]. */
export type TrendTable = Record<string, Record<string, [number, number]>>;
let table: Table | null = null;
let explorer: Table | null = null;
let trend: TrendTable | null = null;
let inflight: Promise<Table | null> | null = null;

const keyOf = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

/** Load the table once; a missing file is silence, never wrong teaching. */
export function ensureContinuationsLoaded(): Promise<Table | null> {
  if (table) return Promise.resolve(table);
  inflight ??= (async () => {
    try {
      const raw = (await loadDataJson(CONTINUATIONS_URL)) as { positions?: Table } | null;
      table = raw && typeof raw === 'object' && raw.positions ? raw.positions : null;
    } catch { table = null; }
    try {
      const raw = (await loadDataJson(EXPLORER_BOOK_URL)) as { positions?: Table; trend?: TrendTable } | null;
      explorer = raw && typeof raw === 'object' && raw.positions ? raw.positions : null;
      trend = raw && typeof raw === 'object' && raw.trend ? raw.trend : null;
    } catch { explorer = null; trend = null; }
    inflight = null;
    return table;
  })();
  return inflight;
}

/** The masters' moves at a position the book lacks, or null. */
export function continuationMovesSync(fen: string): LocalDbMove[] | null {
  // The explorer book first: the same masters' database as the book file,
  // asked live, so it outranks the thinner TWIC sample where both hold a board.
  const deeper = explorer?.[keyOf(fen)];
  if (deeper && deeper.length > 0) return deeper;
  const hit = table?.[keyOf(fen)];
  return hit && hit.length > 0 ? hit : null;
}

/** Master games per move at a position in the two eras, or null when the
 *  explorer book never asked here. */
export function trendCountsSync(fen: string): Record<string, [number, number]> | null {
  return trend?.[keyOf(fen)] ?? null;
}

/** Test seam — inject a table directly. */
export function __setContinuationsForTests(t: Table | null): void { table = t; inflight = null; }
/** Test seam — inject the explorer book (positions and trend counts). */
export function __setExplorerBookForTests(b: { positions?: Table; trend?: TrendTable } | null): void {
  explorer = b?.positions ?? null;
  trend = b?.trend ?? null;
}
