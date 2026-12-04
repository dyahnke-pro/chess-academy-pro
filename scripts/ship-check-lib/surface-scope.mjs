/**
 * WHICH FILES OWE A FRESH SURFACE MAP — the one derivation, importable.
 *
 * 🔒 ONE DERIVATION, and it is a LEAF so it can be tested (2026-12-04). This
 * lived inside `scripts/surface-map.mjs`, which runs a CLI at import, so the
 * predicate could not be tested and was only ever exercised through the gate
 * it decides. That is how the hole below survived: the instrument answered
 * "all maps fresh" and nobody could ask it anything else.
 *
 * THE HOLE. `SURFACE_PATTERNS` is a hand-written prefix list over
 * `src/services/`, and it answers a judgement call honestly: which files carry
 * enough blast radius to be REQUIRED to have a map. It was also deciding which
 * EXISTING maps get verified, and those are different questions. Anything
 * mapped by explicit path fell out of the verified set for good:
 * `flexibleMove.ts` carried a map reading "489 lines · 2 importers" against a
 * file of 620 lines with 5 importers, and `--verify` printed "all maps fresh"
 * over it — seven such maps were stale at once. A session then read that map
 * and was handed the wrong blast radius by the very instrument built to give
 * it: convention-rots, inside the tool that exists to stop convention rotting.
 *
 * So: the pattern list says who MUST be mapped; an existing map file says who
 * must be KEPT fresh. Map a file by path once and it can never drift back out.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const MAP_DIR = 'docs/surface-maps';

/**
 * WHICH FILES ARE REQUIRED TO HAVE A MAP.
 *
 * Scoped to the coach teaching spine, because that is where the shared
 * computers live: `positionFacts`, `coachDecider`, `voiceFacts`, the weakness
 * spine and the narration lanes feed review/learn/play/chat/tactics AT ONCE, so
 * a change to one reaches all of them (CLAUDE.md §MAP EVERY SURFACE). A data
 * JSON or a kid surface does not carry that blast radius and is not listed.
 */
export const SURFACE_PATTERNS = [
  /^src\/components\/Coach\//,
  /^src\/coach\//,
  /^src\/hooks\/use(Teach|LiveCoach|PhaseNarration|PositionNarration|StrictNarration|WalkthroughRunner|ChessGame|DiscussionPractice)/,
  // `rating|amateur|theory` added 2026-09-17: ratingBands is THE rating→tier
  // and rating→explorer-band taxonomy (criticality, slip interjection, hint
  // register, and the band deciding whose games we quote back); amateurPlayCache
  // and theoryDeparture are its two biggest consumers and are fact producers in
  // their own right. All three carry spine blast radius and owed a map.
  /^src\/services\/(coach|narration|teaching|voice|weakness|review|tactic|position|concept|note|corpus|curated|method|fact|ply|opening|refuted|plan|grounded|mistake|drill|explain|pin|threat|importance|need|selector|decider|lookahead|dna|principle|exchange|criticality|attribut|transfer|foresight|habit|misconception|rating|amateur|theory)[A-Za-z]*\.ts$/,
];

/** Required to have a map, by the judgement above. */
export const isSurface = (p) =>
  SURFACE_PATTERNS.some((re) => re.test(p)) && /\.(ts|tsx)$/.test(p) && !/\.test\.tsx?$/.test(p);

export const slugFor = (p) => p.replace(/^src\//, '').replace(/[/]/g, '__').replace(/\.tsx?$/, '');

/** Has a map on disk, so it owes freshness whatever the pattern list says. */
export const hasMap = (p, repo = REPO) => existsSync(join(repo, `${MAP_DIR}/${slugFor(p)}.md`));

/** A changed file owes a fresh map if it is required to have one OR already has one. */
export const owesMap = (p, repo = REPO) => isSurface(p) || hasMap(p, repo);

function git(args, repo) {
  try { return execFileSync('git', args, { cwd: repo, encoding: 'utf-8' }); } catch { return ''; }
}

/** Every changed file that owes a fresh map: committed since the merge base,
 *  plus the working tree, plus the index. */
export function changedSurfaceFiles(repo = REPO) {
  const base = git(['merge-base', 'HEAD', 'origin/main'], repo).trim() || 'HEAD~1';
  const names = new Set();
  for (const chunk of [
    git(['diff', '--name-only', base, 'HEAD'], repo),
    git(['diff', '--name-only'], repo),
    git(['diff', '--name-only', '--cached'], repo),
  ]) {
    for (const l of chunk.split('\n')) if (l.trim()) names.add(l.trim());
  }
  return [...names]
    .filter((f) => existsSync(join(repo, f)))
    .filter((f) => owesMap(f, repo))
    .sort();
}
