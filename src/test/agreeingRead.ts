// A second read that agrees with a test's own reads (`secondReads`).
/** A second read that agrees with `reads` (each score a centipawn off, so it is a read of its own): for a test
 *  of what a price SAYS once a second read agrees; whether one agrees is tested in tryPriceSecondRead.test.ts. */
export function agreeing(reads: ReadonlyArray<{ evaluation: number; mate: number | null; moves: readonly string[] }>): Array<{ depth: number; lines: Array<{ evaluation: number; mate: number | null; moves: readonly string[] }> }> {
  return [{ depth: 16, lines: reads.map((r) => ({ evaluation: r.mate === null ? r.evaluation + 1 : r.evaluation, mate: r.mate, moves: r.moves })) }];
}
