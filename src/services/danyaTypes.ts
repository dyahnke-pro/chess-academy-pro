// HIS IDEA TYPES — THE DECIDER SPEAKS ONLY THESE (Danya build, David
// 2026-12-08: "the decider speaks ONLY his idea types, nothing else").
//
// A TYPE is one sharp kind of computed fact that states one of his ideas,
// fitted on his 5 benchmark games (`scripts/danya-gold/fit-types.py` →
// `src/data/danya-types.json`): a cell of (computer, kind, idea, seat), split
// where it pays by the computer's own sub-kind (`variant`, read off the fact's
// id — a try line's `plan` / `hits` / `wins`…) and by whether it is about the
// move played (`about`). Never a whole family. Each row carries its rate: of
// the facts of that type fired on his boards, the share that were his idea
// there.
//
// The match is pure code over fields every ThoughtFact carries. A matched fact
// is his; the composer is handed two lists — his facts and the rest — and
// speaks ONLY his: Review every one, a lesson (Learn's register) the top
// `learnK` by the type's rate. The rest are HELD as `not-his-idea`, never
// deleted: every computer still runs and still feeds the student's record.
// New types are new rows of data, never new code. ONE FLAG (`TYPE_SELECT`)
// puts the old door back for comparison.

import table from '../data/danya-types.json';

export type TypeSelect = 'types' | 'old';
/** THE ONE FLAG. `old` restores the fitted selector / the kind bar. */
export const TYPE_SELECT: TypeSelect = 'types';
let override: TypeSelect | null = null;
export function typeSelect(): TypeSelect { return override ?? TYPE_SELECT; }
/** Measure tests only: run the old door on the same facts. */
export function setTypeSelectForTests(v: TypeSelect | null): void { override = v; }

/** The fields of a fact a type reads — a ThoughtFact has them all. */
export interface TypedFact {
  id: string;
  computer: string;
  kind: string;
  idea: string;
  seat: string;
  squares: readonly string[];
  text: string;
}

export interface DanyaType {
  id: string;
  description: string;
  computers: string[];
  match: { computer: string; kind: string; idea: string; seat: string; variant?: string; about?: 'played' | '1' | '0' };
  examples: string[];
  fired: number;
  his: number;
  rate: number;
}

interface TypeTable { learnK: number; variantAt: Record<string, number>; types: DanyaType[] }
const SHIPPED = table as unknown as TypeTable;
let TABLE: TypeTable = SHIPPED;
/** Measure tests only: a table fitted without the game scored (held out). */
export function setTypeTableForTests(t: TypeTable | null): void { TABLE = t ?? SHIPPED; index = null; }
export type { TypeTable };

/** Computers whose fact id names a try move (`…:try:<uci>:…`). */
const TRY_COMPUTERS: ReadonlySet<string> = new Set(['tryLines', 'whyNotMove', 'temptingOnBoard']);
const SQUARE = /[a-h][1-8]/g;

/** The computer's own sub-kind, read off its id (the fitter reads the same). */
export function factVariant(f: Pick<TypedFact, 'computer' | 'id'>): string | null {
  const n = TABLE.variantAt[f.computer];
  if (n === undefined) return null;
  return f.id.split(':')[n] ?? null;
}

/** Is it about the move played: `played` (a try that IS the move), `1` (it
 *  touches the move's squares), `0`. No move (a board read) → `0`. */
export function factAbout(f: TypedFact, moveSquares: ReadonlySet<string> | null): 'played' | '1' | '0' {
  if (!moveSquares || moveSquares.size === 0) return '0';
  if (TRY_COMPUTERS.has(f.computer)) {
    const uci = f.id.split(':')[2] ?? '';
    if (uci.length >= 4 && moveSquares.has(uci.slice(0, 2)) && moveSquares.has(uci.slice(2, 4)) && uci.slice(0, 2) !== uci.slice(2, 4)) return 'played';
  }
  const idTail = f.id.includes(':') ? f.id.slice(f.id.indexOf(':') + 1) : '';
  const sq = new Set<string>([...f.squares, ...(f.text.match(SQUARE) ?? []), ...(idTail.match(SQUARE) ?? [])]);
  for (const s of sq) if (moveSquares.has(s)) return '1';
  return '0';
}

let index: Map<string, DanyaType[]> | null = null;
function byFamily(): Map<string, DanyaType[]> {
  if (index) return index;
  index = new Map();
  for (const t of TABLE.types) {
    const k = `${t.match.computer}|${t.match.kind}|${t.match.idea}|${t.match.seat}`;
    const list = index.get(k) ?? [];
    list.push(t);
    index.set(k, list);
  }
  return index;
}

/** THE MATCH: the type this fact is, or null (not one of his ideas). */
export function hisType(f: TypedFact, moveSquares: ReadonlySet<string> | null): DanyaType | null {
  const cands = byFamily().get(`${f.computer}|${f.kind}|${f.idea}|${f.seat}`);
  if (!cands) return null;
  const variant = factVariant(f);
  const about = factAbout(f, moveSquares);
  for (const t of cands) {
    if (t.match.variant !== undefined && t.match.variant !== variant) continue;
    if (t.match.about !== undefined && t.match.about !== about) continue;
    return t;
  }
  return null;
}

export type TypeSurface = 'lesson' | 'review';

/** THE TWO LISTS: his facts (with their type, best rate first) and the rest. */
export function splitByType<F extends TypedFact>(
  facts: readonly F[],
  moveSquares: ReadonlySet<string> | null,
): { his: { fact: F; type: DanyaType }[]; rest: F[] } {
  const his: { fact: F; type: DanyaType }[] = [];
  const rest: F[] = [];
  for (const f of facts) {
    const t = f.text.trim() ? hisType(f, moveSquares) : null;
    if (t) his.push({ fact: f, type: t });
    else rest.push(f);
  }
  his.sort((a, b) => b.type.rate - a.type.rate);
  return { his, rest };
}

/** WHAT SPEAKS: Review every one of his facts; a lesson the top `learnK`. */
export function pickByType<F extends TypedFact>(
  facts: readonly F[],
  moveSquares: ReadonlySet<string> | null,
  surface: TypeSurface,
): { kept: F[]; held: F[] } {
  const { his } = splitByType(facts, moveSquares);
  const chosen = new Set<F>((surface === 'lesson' ? his.slice(0, TABLE.learnK) : his).map((h) => h.fact));
  return { kept: facts.filter((f) => chosen.has(f)), held: facts.filter((f) => !chosen.has(f)) };
}
