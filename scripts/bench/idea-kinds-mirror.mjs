/**
 * THE ONE IDEA VOCABULARY, read by a plain node script — PARSED from
 * `src/services/danyaIdeaKinds.ts`, never copied from it.
 *
 * A hand-written second copy of `IDEA_AS_KINDS` is the duplicated-constant rot
 * CLAUDE.md names: it would read correctly the day it was written and silently
 * disagree the first time a kind is added, which in a measurement means a
 * number nobody can trust and a computer built for an idea the coach already
 * says. So this reads the module's own text. If the shape it expects ever
 * changes it THROWS rather than returning a short table — a measurement that
 * quietly scores half the kinds is worse than one that fails.
 */
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.join(new URL('../..', import.meta.url).pathname, 'src/services/danyaIdeaKinds.ts');
const src = fs.readFileSync(SRC, 'utf8');

const block = (re, what) => {
  const m = re.exec(src);
  if (!m) throw new Error(`idea-kinds-mirror: ${what} not found in danyaIdeaKinds.ts — the vocabulary moved; fix the parse rather than hand-copying the table`);
  return m[1];
};

/** Each `IdeaKind` → the kinds of his it states. */
export const IDEA_AS_KINDS = Object.fromEntries(
  [...block(/IDEA_AS_KINDS: Record<IdeaKind, Kind\[\]> = \{([\s\S]*?)\n\};/, 'IDEA_AS_KINDS').matchAll(/'?([a-z-]+)'?\s*:\s*\[([^\]]*)\]/g)]
    .map((m) => [m[1], m[2].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean)]),
);

/** Kinds whose point is a TARGET: the coach must name the same square. */
export const TARGETED = new Set(
  block(/TARGETED: ReadonlySet<Kind> = new Set<Kind>\(\[([\s\S]*?)\]\)/, 'TARGETED')
    .split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean),
);

if (Object.keys(IDEA_AS_KINDS).length < 20 || TARGETED.size < 5) {
  throw new Error(`idea-kinds-mirror: parsed ${Object.keys(IDEA_AS_KINDS).length} ideas and ${TARGETED.size} targeted kinds — too few, so the parse is broken`);
}

/** THE PROSE HALF: how each kind reads in a sentence (`LEXICON`), compiled for
 *  node. The only JS-only construct in the TS source is one lookbehind, which
 *  node's RegExp supports, so the patterns transfer as written. */
export const LEXICON = Object.fromEntries(
  [...block(/LEXICON: Record<Kind, RegExp> = \{([\s\S]*?)\n\};/, 'LEXICON').matchAll(/^\s*'?([a-z-]+)'?:\s*\/(.*)\/,\s*$/gm)]
    .map((m) => [m[1], new RegExp(m[2], 'i')]),
);
if (Object.keys(LEXICON).length < 30) {
  throw new Error(`idea-kinds-mirror: parsed ${Object.keys(LEXICON).length} lexicon rows — too few, so the parse is broken`);
}
