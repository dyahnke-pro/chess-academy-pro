/** ONE CLAIM PER FACT, WHATEVER THE PRODUCER CALLED IT. `ideaClaim` is what
 *  the say-once ledger and the subsumption pass compare, so two producers that
 *  state one fact in different registers must land on one string. */
import { describe, it, expect } from 'vitest';
import { ideaClaim } from './ideaKind';

describe('two labels, one claim', () => {
  it('a threat and pressure on one square are the SAME claim', () => {
    // "From there it hits their pawns on c2 and h2" (`intoTheirCamp`, which
    // claims its hits as `pressure`) and "It also attacks their pawn on c2"
    // (the move's job, `threat`) are one fact in two registers. Keyed on the
    // exact kind they were two claims, and the decision baseline's
    // sicilianClosed 1000 ply 56 said both, three sentences apart.
    expect(ideaClaim('pressure', ['c2'])).toBe(ideaClaim('threat', ['c2']));
  });

  it('but a mate, a check, a tempo gain and a tactic stay their own claims', () => {
    // Their whole `attack` family would be too wide: collapsing these would
    // silence a mate because a tempo was mentioned on the same square. The
    // wide version was tried as a square bar and deleted two real threats —
    // PLAN.md, "RULED OUT, with numbers".
    const kinds = ['mate', 'check', 'tempo', 'tactic', 'threat'] as const;
    expect(new Set(kinds.map((k) => ideaClaim(k, ['g7']))).size).toBe(kinds.length);
  });

  it('the squares still decide, and their order does not', () => {
    expect(ideaClaim('threat', ['c2'])).not.toBe(ideaClaim('threat', ['h2']));
    expect(ideaClaim('threat', ['c2', 'h2'])).toBe(ideaClaim('pressure', ['h2', 'c2']));
  });
});
