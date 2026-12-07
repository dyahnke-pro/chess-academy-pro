// WHAT IS HANDED TO THE VOICE AT ALL (WO-DANYA-COMPOSER3, 2026-12-07, David:
// "the decider passes only what triggers Naroditsky's teaching").
//
// Measured on the transcript gold (8 of his games, his ideas tied to their
// moves, `scripts/danya-gold/select-study.py`): of ~120 computers that speak on
// a lesson move, 63 never state anything he says, and `tryLines` offers ~40
// lines a move of which he names 1–3%. A whole-computer whitelist was tried
// before and separates at AUC .48; the cut that works is PER FACT KIND inside
// a computer (`factKind`: the fact's id with its squares and numbers blanked —
// "tryLines:try:#:hits", "evalWords:standing~eval~N…").
//
// So, before the fitted selector (`danyaSelect`) picks a move's few facts:
//   1. A fact whose computer his talk never matched on the training videos is
//      held. Any other fact passes when its kind's rate — smoothed toward its
//      computer's, which is smoothed toward the corpus's — is above `tau`.
//      The table is fitted on the training videos only
//      (`scripts/danya-gold/pass-sim2.py --write`); the held-out pair is never
//      read.
//   2. A TRY that is not the move played and drops material on its face (one
//      capture of theirs wins more right after it: `TryEye.faceLoss`) is held
//      — David: "only lines that LOOK like they work". Measured: the human
//      model's P at the rating does NOT separate the tries he names (AUC
//      .50–.52); the face loss barely does (.54–.56). It is kept as his rule,
//      not as a win.
//   3. ONE CLAIM, ONE OWNER: when two computers say what the move does
//      (group `move`) or the verdict (group `verdict`) as the same idea on a
//      square in common, the kind that states his ideas more often owns it —
//      the move-job family (moveJob, the board teacher, the fundamentals, the
//      aspects) and the three verdict computers said one claim several ways.
// Every held fact is HELD (`not-his-idea`), never deleted: its computer ran
// and fed the student's record.

import passTable from '../data/danya-pass.json';
import type { SelectSurface } from './danyaSelect';

interface PassTable {
  base: number;
  m: number;
  tau: number;
  /** computer → [facts, his] on the training videos */
  computers: Record<string, [number, number]>;
  /** fact kind → [facts, his] */
  kinds: Record<string, [number, number]>;
}
const SHIPPED = passTable as unknown as Record<SelectSurface, PassTable>;
const TABLES: Record<SelectSurface, PassTable> = { ...SHIPPED };
/** Measure tests only: a table fitted without the held-out games. */
export function setDanyaPassTableForTests(t: PassTable | null, surface: SelectSurface): void { TABLES[surface] = t ?? SHIPPED[surface]; }
export type { PassTable };

/** The fact's kind: its id with squares, moves and numbers blanked, first four
 *  segments. MUST mirror `fact_kind` in the fitter. */
export function factKind(id: string): string {
  return id.replace(/[a-h][1-8]/g, '#').replace(/#+[qrbn]?/g, '#').replace(/\d+/g, 'N').split(':').slice(0, 4).join(':');
}

/** The fields the handover reads — a ThoughtFact has them all. */
export interface PassableFact {
  id: string;
  computer: string;
  idea: string;
  group: string;
  squares: readonly string[];
  text: string;
  tryEye?: { p: number; faceLoss: number; played: boolean };
}

/** How often he says a fact of this kind (training videos, smoothed). Zero
 *  for a computer his talk never matched. MUST mirror `rate` in the fitter. */
export function passRate(f: Pick<PassableFact, 'id' | 'computer'>, surface: SelectSurface): number {
  const t = TABLES[surface];
  const c = t.computers[f.computer];
  if (!c || c[1] === 0) return 0;
  const cr = (c[1] + t.m * t.base) / (c[0] + t.m);
  const k = t.kinds[factKind(f.id)] ?? [0, 0];
  return (k[1] + t.m * cr) / (k[0] + t.m);
}

/** A try nobody should be walked down: not the move played, and it drops
 *  material at a glance. */
export function tryOnItsFace(f: PassableFact): boolean {
  return f.computer === 'tryLines' && !!f.tryEye && !f.tryEye.played && f.tryEye.faceLoss > 0;
}

/** The groups where one claim has one owner. */
const OWNED_GROUPS: ReadonlySet<string> = new Set(['move', 'verdict']);

/** THE HANDOVER: which of `facts` reach the selector. `exempt` facts (the
 *  locked exemptions) always pass and own nothing. */
export function handOver<F extends PassableFact>(facts: readonly F[], surface: SelectSurface, exempt: ReadonlySet<F>): { passed: F[]; held: F[]; rates: Map<F, number> } {
  const t = TABLES[surface];
  const rates = new Map<F, number>();
  const ok: F[] = [];
  for (const f of facts) {
    const r = passRate(f, surface);
    rates.set(f, r);
    if (exempt.has(f)) { ok.push(f); continue; }
    if (r <= t.tau || tryOnItsFace(f)) continue;
    ok.push(f);
  }
  // One claim = same group, same idea, a square in common, said by two
  // DIFFERENT computers (a computer's own facts of one idea on other squares
  // are other claims, and among its own the composer's same-idea hold
  // decides). The kind that states his ideas more often owns it; a tie
  // keeps both for that hold.
  const loses = new Set<F>();
  for (const f of ok) {
    if (exempt.has(f) || !OWNED_GROUPS.has(f.group)) continue;
    for (const g of ok) {
      if (g === f || exempt.has(g) || g.computer === f.computer || g.group !== f.group || g.idea !== f.idea) continue;
      if (!f.squares.some((sq) => g.squares.includes(sq))) continue;
      if ((rates.get(g) ?? 0) > (rates.get(f) ?? 0)) { loses.add(f); break; }
    }
  }
  const passed = ok.filter((f) => !loses.has(f));
  const keep = new Set(passed);
  return { passed, held: facts.filter((f) => !keep.has(f)), rates };
}
