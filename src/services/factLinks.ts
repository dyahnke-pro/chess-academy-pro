// LINKED FACTS (David 2026-12-09: "linking is best when it's called for … make
// sure the builders know the rule set so it doesn't cause any third order
// issues"). Some of his ideas are two DIFFERENT calculations said as one: the
// try computer finds "if …g5, the bishop falls", the eval computer says "White
// is clearly better", and his idea is both. A link joins the two facts into ONE
// fact before the decider sees them, so the decider picks or holds the pair
// whole (one to one with the renderer) and the fit fires both or neither.
//
// THE RULES (docs/danya-build/README.md § Linking holds the same list):
//  1. A link joins two DIFFERENT calculations made by two DIFFERENT computers.
//     If the missing half is the same calculation, finish that computer instead.
//  2. One computer, one job: never add a second, different calculation to a
//     computer to close an idea — build the second computer and link it.
//  3. Exactly two facts per link. No chains, no fact in two links (the first
//     row in the table that matches wins).
//  4. Every link needs an ANCHOR on the board: the two facts must share a
//     square, or be about the same move. No anchor, no link — the two stand
//     alone, as they always do when only one fires.
//  5. Each half must be true and sayable on its own. A link never makes a
//     wrong half right.
//  6. Links live ONLY in `FACT_LINKS` below, each with the gold ideas it was
//     made for and why. No other file joins facts.
//  7. The joined fact keeps the lead's computer, carries both halves' claims
//     plus `link:<id>`, and is measured, verified and fitted as one idea.
import type { ThoughtFact } from './thoughtComposer';
import { renderLinked } from './teachingSentence';

/** 'try-square': the lead is a try (claim `try:<uci>:…`) whose move lands on
 *  the square the support names last in its claim (the other square). */
export type LinkAnchor = 'square' | 'move' | 'try-square';

export interface FactLink {
  /** Short id, said in the claim `link:<id>`. */
  id: string;
  /** Claim-key prefix of the lead fact (e.g. 'try:wins'). */
  lead: string;
  /** Claim-key prefix of the supporting fact (e.g. 'eval:verdict'). */
  support: string;
  anchor: LinkAnchor;
  /** The gold ideas this link was made for (video#index). */
  ideas: readonly string[];
  /** Why these are one idea, in a line. */
  why: string;
}

/** THE ONE TABLE. Builders add rows here, nowhere else. */
export const FACT_LINKS: readonly FactLink[] = [
  {
    // The try's reply hits the piece and a second unit on the other square
    // (tryLines), and the square chosen does real work the other does not
    // (squareReads): his "on f5 the bishop would be exposed to Qf3 and aimless".
    id: 'exposed-square',
    lead: 'try:double-hit',
    support: 'square:quieter',
    anchor: 'try-square',
    ideas: ['1671V8LrEwk#39'],
    why: 'two calculations (the try line on the other square, the work the chosen square does) said as one choice of square',
  },
];

const hasClaim = (f: ThoughtFact, prefix: string): boolean => f.claims.some((c) => c === prefix || c.startsWith(`${prefix}:`));
const moveKeys = (f: ThoughtFact): string[] => f.claims.filter((c) => c.startsWith('move:'));

function anchored(a: ThoughtFact, b: ThoughtFact, anchor: LinkAnchor, support = ''): boolean {
  if (anchor === 'square') return a.squares.some((s) => b.squares.includes(s));
  if (anchor === 'try-square') {
    const lands = a.claims.flatMap((c) => { const m = /^try:([a-h][1-8])([a-h][1-8])/.exec(c); return m ? [m[2]] : []; });
    const named = b.claims.flatMap((c) => (c.startsWith(`${support}:`) ? [c.split(':').pop() as string] : []));
    return lands.some((s) => named.includes(s));
  }
  const am = moveKeys(a);
  return am.length > 0 && moveKeys(b).some((k) => am.includes(k));
}

/** Join the linked pairs on one board. Facts in no link pass through as they
 *  are; a link fires only when both halves are present and anchored. */
export function linkFacts(facts: readonly ThoughtFact[], links: readonly FactLink[] = FACT_LINKS): ThoughtFact[] {
  if (!links.length) return [...facts];
  const used = new Set<ThoughtFact>();
  const joined = new Map<ThoughtFact, ThoughtFact>();
  for (const l of links) {
    for (const a of facts) {
      if (used.has(a) || !hasClaim(a, l.lead)) continue;
      const b = facts.find((x) => x !== a && !used.has(x) && x.computer !== a.computer && hasClaim(x, l.support) && anchored(a, x, l.anchor, l.support));
      if (!b) continue;
      used.add(a); used.add(b);
      joined.set(a, {
        ...a,
        text: renderLinked(a.text, b.text),
        ...(a.alsoText !== undefined ? { alsoText: renderLinked(a.alsoText, b.text) } : {}),
        claims: [...a.claims, ...b.claims.filter((c) => !a.claims.includes(c)), `link:${l.id}`],
        squares: [...a.squares, ...b.squares.filter((s) => !a.squares.includes(s))],
        weight: Math.max(a.weight, b.weight),
      });
    }
  }
  return facts.filter((f) => !used.has(f) || joined.has(f)).map((f) => joined.get(f) ?? f);
}
