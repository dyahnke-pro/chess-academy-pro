/**
 * openingGenerator
 * ----------------
 * Real-time LLM generation of opening walkthrough trees. The user
 * says "Teach me [any opening]" → surface routing checks the static
 * registry → checks the Dexie cache → if both miss, calls this
 * service which:
 *   1. Calls Anthropic (forced) with a system prompt that includes
 *      the WalkthroughTree schema + a condensed Vienna sample +
 *      formatting rules.
 *   2. Parses the LLM's JSON response.
 *   3. Runs the validation harness (structural + legality).
 *   4. On validation failure: ONE retry with the failure messages
 *      fed back as context.
 *   5. On success: returns the tree. Caller persists to Dexie.
 *
 * Per CLAUDE.md and conversation context, this is a single-user app,
 * so per-call API cost (~$0.10–0.50) is fine. Caching means each
 * opening is generated at most once per user.
 *
 * Voice consistency: the prompt explicitly references Vienna's
 * voice and supplies a sample node so the LLM mimics the pattern.
 * Style drift is the main risk; that's why we anchor on a sample.
 */
import { Chess, type Move } from 'chess.js';
import { openingKeyFromSans } from './openingKey';
import { perspectiveRule } from './perspectiveRule';
import { buildExplorerBranches, resultsLine } from './explorerTeachLine';
import { continueSentence } from '../utils/openSentence';
import { computedPlanAt } from './computedPlan';
import { storedTreeAnswer } from './deepTree';
import puzzleData from '../data/puzzles.json';
import { extractMentionedSquares, MAX_CANDIDATE_HIGHLIGHTS, squaresNamedNotMoves, type LineMove } from './arrowEngine';
import { getCoachChatResponse, getCoachStructuredResponse, voiceFacts } from './coachApi';
import {
  validateMoveLegality,
  validateTreeMoveLegality,
  formatIssues,
  stripSanAnnotations,
} from '../data/openingWalkthroughs/validate';
import {
  findRelatedDbEntries,
  resolveOpeningEntry,
  resolveCuratedVariation,
  findSiblingExtensionBranches,
  findShortestCanonicalPgn,
  shortestSameNamePgn,
  resolveTeachSpine,
  findContinuationsAtPly,
  inferStudentSideFromName,
  type ForkBranch,
} from './openingDetectionService';
import { db, type CachedOpening } from '../db/schema';
import { gradeNarrationText, gradeNarrationAcrossLine } from './coachAnswerGates';
import { narrateContinuationMove } from './continuationMoveNarration';
import { logAppAudit } from './appAuditor';
import { buildDanyaTeachingBlock, noteAtPosition, spokenBeatText } from './danyaTeachingService';
import { BRIEFING_LINE_PLIES, forkLessonVoice, newLessonVoice, type LessonVoice } from './reviewMoveBriefing';
import { lessonThought } from './moveThoughtFacts';
import { authoredNoteAt, authoredEntryFor } from './authoredOpeningNotes';
import { landedTacticTeaching } from './dnaLineNarrator';
import authoredRepertoire from '../data/repertoire.json';
import { deriveNarrationArrows } from './narrationArrows';
import { splitSentences, squaresInText } from './narrationSegments';
import { stockfishEngine } from './stockfishEngine';
import { refutedAlternative, candidatesForPosition, type RefutedAlternative } from './refutedAlternative';
import { nullMoveFen, type IntentReads } from './moveIntent';
import type { AnalysisLine } from '../types';
import { fanCostCp, uciOfSan } from './moveCost';
import { ensureMastersDbLoaded, mastersMovesSync } from './masterPlayLookup';
import { loadStudentNeedContext } from './studentNeedLoader';
import { coldStudent } from './needScore';
import { getPlayerRating } from './playerRatingService';
import { scoreEveryMove } from './humanReply';
import type { ReplyRead } from './ifTheyPlay';
import { DEFAULT_STUDENT_RATING } from './ratingBands';
import { selectTeaching, summarizeTeaching, renderThesis, pliesFromSans, type SelectorPly } from './teachingSelector';
import { loadOpeningIdentity, openingIdentityLine } from './openingIdentity';
import { registerFor } from '../coach/surfaceContract';
import { detectTactics } from './tacticsDetector';
import { stageArrayHasUsableEntry } from './stageEntryValidity';
import type {
  WalkthroughTree,
  WalkthroughTreeNode,
  NarrationSegment as NarrationSegmentType,
  ConceptCheckQuestion,
  FindMoveQuestion,
  DrillLine,
  PunishLesson,
} from '../types/walkthroughTree';
import { proofCut } from './exchangeLedger';
import { sideToMoveAs } from './threatOut';
import { captureContextsAlong, type PrevCaptureContext } from './pvPlayback';
import { writerFor, thoughtSettings } from './writerRegister';

/** Render a Lichess-DB entry list as a numbered, prompt-friendly
 *  block. Each line: "  {N}. [ECO] Name :: PGN". */
function formatDbEntriesForPrompt(
  entries: Array<{ eco: string; name: string; pgn: string }>,
): string {
  return entries
    .map((e, i) => `  ${i + 1}. [${e.eco}] ${e.name} :: ${e.pgn}`)
    .join('\n');
}

/** Build the BOOK SOURCE block to inject into LLM prompts. Pulls
 *  Lichess-DB entries related to the opening name and formats them
 *  so the LLM has a "book on the table" of verified PGN sequences
 *  to anchor on. Empty string when the DB has nothing for the name
 *  (in which case the LLM falls back to training-memory). */
/** TEACHING grounding for a STAGE prompt.
 *
 *  The walkthrough spine was moved off the pre-1930 book corpus and onto the
 *  farmed teaching notes (David 2026-07-12, "unwire the books"), but the STAGES
 *  — the concept checks, find-the-move questions, drills and punishes the
 *  student actually works through after watching — were left on the books. So
 *  the lesson taught one set of ideas and then quizzed a different, century-old
 *  set. The notes are what the coach just said; the questions should come from
 *  the same place.
 *
 *  Opening-level rather than per-ply: a stage spans many positions, so the note
 *  selection keys off the opening name and the canonical spine.
 *
 *  This ADDS to the book block rather than replacing it — the book block is
 *  what carries the DB move sequences a stage must stay inside (G3), and those
 *  are load-bearing for legality. Only the IDEAS move to the notes. */
function buildStageTeachingBlock(openingName?: string): string {
  if (!openingName) return '';
  try {
    const entry = resolveOpeningEntry(openingName);
    const block = buildDanyaTeachingBlock({
      historySans: entry?.moves ?? [],
      openingName: entry?.canonicalName ?? openingName,
      maxNotes: 6,
    });
    if (!block) return '';
    void logAppAudit({
      kind: 'book-grounding-injected',
      category: 'subsystem',
      source: 'openingGenerator.stageTeaching',
      summary: `stage prompt grounded with teaching notes for "${openingName}" (${block.length} chars)`,
    });
    return `${block}

USE THE TEACHING ABOVE. The questions, labels and explanations you write must
draw on those ideas — they are what the coach already taught the student in the
walkthrough, so a stage that tests something else teaches two different lessons.
Ground the PROSE in them; the move sequences still come from the database lines
below.`;
  } catch {
    return ''; // the corpus is a bonus, never a blocker
  }
}

function buildBookSourceBlock(openingName?: string): string {
  if (!openingName) return '';
  const entries = findRelatedDbEntries(openingName, 30);
  if (entries.length === 0) return '';
  return `

BOOK SOURCE — Lichess opening database. The following PGN sequences are verified from master practice. They are your SOURCE OF TRUTH for move sequences:

${formatDbEntriesForPrompt(entries)}

GROUNDING RULES (this is the most important section):
- Every move sequence you emit (tree spine, fork children, drill moves, punish setupMoves, findMove paths) MUST be a prefix or extension of one of the lines above.
- DO NOT invent novel move sequences from training memory. The lines above are the authoritative theory; if a move you'd otherwise play isn't represented here, don't play it.
- Forks should land at positions where the database itself splits (i.e., the parent PGN above has multiple sub-variations diverging at that ply). Each fork child's first move = the divergence move of one listed line.
- Within a branch, continue down the chosen line's PGN. Do NOT mix moves from different lines in the same branch.
- For punish lessons: the inaccuracy + punishment can be moves NOT in the database (since traps by definition deviate from main theory), but the setupMoves leading up to the inaccuracy MUST be a prefix of a listed line. The punishment + followup should land back on or near a known line.`;
}

/** Defensively normalize an LLM-emitted JSON string before parse:
 *    - smart double quotes → straight double quotes (LLM occasionally
 *      uses curly " " as STRING DELIMITERS, which JSON.parse rejects)
 *    - smart single quotes → straight apostrophes (cosmetic, not a
 *      parse-breaker but keeps text uniform)
 *    - literal NEL / line-separator / paragraph-separator chars in
 *      strings → spaces (these are valid Unicode but iOS Safari
 *      sometimes treats them as illegal in JSON strings)
 *    - tab characters in strings → spaces (also iOS Safari sensitive)
 *  Production audit (builds c95ccc9 + 41154ec) caught Philidor +
 *  Hampe-Allgaier + Najdorf failing JSON.parse with iOS Safari's
 *  "Expected '}'" message and no position info. The position is
 *  always somewhere INSIDE the response — and the recurring suspect
 *  is character-class issues invisible in the audit dump. */
function preprocessForParse(text: string): string {
  // Use Unicode escapes inside the character classes — U+2028 and
  // U+2029 are line terminators in JS source, so writing them as
  // literal chars in a regex literal breaks the parser across lines.
  let out = text
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u0085\u2028\u2029]/g, ' ')
    .replace(/\t/g, ' ');
  // Quote bare object keys. Production audit (build 7dc700f) caught
  // "Italian Game: Blackburne-Kosti\u0107 Gambit" failing both attempts on
  // iOS Safari's "Property name must be a string literal" \u2014 the LLM
  // emitted unquoted keys like `{ node: { san: "e4" } }` for niche
  // openings it knows less well. Anchor on a newline + indentation +
  // identifier + colon \u2014 JSON keys appear at line start in pretty-
  // printed output, and JSON strings can't legally contain raw
  // newlines, so this won't touch prose values.
  out = out.replace(/(\n\s+)([a-zA-Z_][a-zA-Z0-9_]*)(\s*:)/g, '$1"$2"$3');
  return out;
}

/** Walk a parsed tree and ensure every node carries a `children`
 *  array. Production audit (build 62a884d) caught an unhandled
 *  rejection — `t.children.length` undefined — recursing through a
 *  Sicilian tree shortly after a JSON parse failure. The crash bubbled
 *  up because downstream walkers (validate, normalizeTreeSans,
 *  auditMoveQuality, useTeachWalkthrough) all trust `node.children` to
 *  be an array. If the LLM's JSON parses but a node omits `children`,
 *  every walker explodes. Failing the parse loudly here keeps a
 *  half-formed tree from leaking into Dexie cache or the runtime. */
export function assertTreeShape(tree: unknown): asserts tree is WalkthroughTree {
  if (!tree || typeof tree !== 'object') {
    throw new Error('tree is not an object');
  }
  const root = (tree as { root?: unknown }).root;
  if (!root || typeof root !== 'object') {
    throw new Error('tree.root missing');
  }
  function visit(node: unknown, path: string): void {
    if (!node || typeof node !== 'object') {
      throw new Error(`${path}: node is not an object`);
    }
    const n = node as { children?: unknown; san?: unknown };
    // Tolerate leaf nodes the LLM emits without an explicit empty
    // children array — production audit (build 998f5c4) caught
    // "Italian Game: Rousseau Gambit" failing both gen attempts at
    // depth 12 because the deepest node was missing `children: []`.
    // Treat undefined/null as an empty leaf instead of failing.
    if (n.children === undefined || n.children === null) {
      n.children = [];
    }
    if (!Array.isArray(n.children)) {
      throw new Error(`${path}: children missing or not an array`);
    }
    for (let i = 0; i < n.children.length; i += 1) {
      const child = n.children[i] as { node?: unknown } | null | undefined;
      if (!child || typeof child !== 'object' || !child.node) {
        throw new Error(`${path}.children[${i}]: missing .node`);
      }
      const san = (child.node as { san?: unknown }).san;
      const childPath = `${path}.children[${i}]${typeof san === 'string' ? `(${san})` : ''}`;
      visit(child.node, childPath);
    }
  }
  visit(root, 'root');
}

/** Normalize an opening name for cache lookup. Lowercase + trim. */
function normalizeOpeningName(name: string): string {
  return name.trim().toLowerCase();
}

/** `Tour:` / `Face:` mark genuinely DIFFERENT lessons of the same opening — a
 *  quick tour, or the counter side — so they must never share a cache row. Any
 *  canonical key has to carry the prefix the caller asked with. */
const MODE_PREFIX_RE = /^((?:tour:\s*)?(?:face:\s*)?)/;

/** Where a generated tree SHOULD live: the mode prefix the caller used, plus the
 *  opening the tree actually teaches.
 *
 *  The lesson used to be cached under whatever the STUDENT TYPED. `requestedName`
 *  in `CoachTeachPage.handleSubmit` is raw input on four of its five paths (only
 *  the fuzzy branch canonicalizes), so "teach the caro" and "teach me the
 *  Caro-Kann" wrote two rows and each paid the full ~60s build — David 2026-08-05:
 *  "routing takes about 60 seconds because the lesson plans needs to build. It
 *  should cache after first use."
 *
 *  Keying on the tree's own identity also repairs the stage merge for free.
 *  `generateMissingStagesInBackground` is handed `tree.openingName`, and
 *  `mergeStageIntoCache` normalizes THAT to find the row — so with the row filed
 *  under the typed name it was reading a key that did not exist. */
export function canonicalCacheKey(requestedName: string, tree?: WalkthroughTree): string {
  const normalizedRequest = normalizeOpeningName(requestedName);
  const prefix = MODE_PREFIX_RE.exec(normalizedRequest)?.[1] ?? '';
  const base = normalizedRequest.slice(prefix.length).trim();
  if (!base) return normalizedRequest;
  // Resolve the phrasing to the DB's canonical name. `resolveOpeningEntry`'s
  // own doc has said to do this since it was written — "Callers should use the
  // returned canonicalName for cache keys … so that 'najdorf' and 'Sicilian
  // Defense: Najdorf Variation' land on the same cache row" — and no caller
  // did. Resolving on BOTH read and write is what makes a phrasing never seen
  // before hit a row an earlier phrasing built, with no alias to consult.
  // Resolve the PHRASING first, then the tree's own name. Both must go through
  // the resolver or they disagree on spelling: the app writes "Caro-Kann
  // Defence" while the DB is American ASCII ("Caro-Kann Defense"), so keying a
  // write off the tree name and a read off the resolver split one opening
  // across two rows — the exact bug this function exists to close.
  for (const candidate of [base, tree?.openingName]) {
    if (!candidate) continue;
    try {
      const resolved = resolveOpeningEntry(candidate)?.canonicalName;
      if (resolved) return `${prefix}${normalizeOpeningName(resolved)}`;
    } catch { /* try the next candidate */ }
  }
  // No DB match (a constructed matchup, a face-mode counter line): the tree
  // knows what it taught, which is still better than the raw phrasing. A read
  // has no tree, so those land on the alias written at cache time.
  const fromTree = normalizeOpeningName(tree?.openingName ?? '');
  return fromTree ? `${prefix}${fromTree}` : normalizedRequest;
}

/** Meta key pointing a typed phrasing at the row its lesson really lives in. */
const aliasKey = (normalized: string): string => `walkthroughAlias:${normalized}`;

/** Read-through cache: check Dexie before generating. RE-VALIDATES
 *  the cached tree before returning — production audit (build
 *  c2bc340) caught a bad Pirc tree shipping into the cache during
 *  the window before tree-legality validation existed. Re-checking
 *  on retrieval means broken trees from old caches get evicted +
 *  re-generated automatically; users don't have to clear storage. */
/** Sanitize a cached/shared walkthrough tree's post-walkthrough STAGE
 *  arrays (concepts / findMove / drill / punish) by running the SAME
 *  per-entry repairs the fresh-gen path applies (drops illegal /
 *  malformed entries). This is the SOURCE fix for the "trap line / quiz
 *  won't start" crash class (David 2026-07-15): a tree persisted before
 *  a repair shipped — or pulled from the shared cache — can carry a
 *  malformed stage entry (missing `distractors`/`choices`/`candidates`/
 *  `moves`) that throws in a downstream picker/render. `getCachedOpening`
 *  only re-checks tree MOVE legality, not stage-array shape, so sanitize
 *  the stages here at the boundary — every consumer then gets clean
 *  data, and the per-consumer validity guards become defense-in-depth.
 *  Returns the same tree object mutated in place (arrays replaced with
 *  their repaired subsets). */
export function sanitizeTreeStages(tree: WalkthroughTree): WalkthroughTree {
  try {
    if (Array.isArray(tree.concepts) && tree.concepts.length > 0) {
      // The taught main line, so a concept question that EXPLAINS the opening
      // is judged against the positions it actually talks about rather than
      // against move 0 (David 2026-08-01 — 22 true sentences deleted in one
      // lesson). First child at each level = the spine; branches are
      // alternatives the question is not about.
      const mainLine: string[] = [];
      for (let n = tree.root.children?.[0]?.node; n; n = n.children?.[0]?.node) {
        if (n.san) mainLine.push(n.san);
        if (mainLine.length > 40) break; // never walk a malformed cycle
      }
      tree.concepts = repairConceptsStage(tree.concepts, tree.startFen, mainLine).kept;
    }
    if (Array.isArray(tree.findMove) && tree.findMove.length > 0) {
      tree.findMove = repairFindMoveStage(tree.findMove).kept;
    }
    if (Array.isArray(tree.drill) && tree.drill.length > 0) {
      tree.drill = repairDrillStage(tree.drill).kept;
    }
    if (Array.isArray(tree.punish) && tree.punish.length > 0) {
      tree.punish = repairPunishStage(tree.punish).kept;
    }
  } catch {
    // A repair throwing on wildly-malformed data must not break the read
    // — the per-consumer validity guards still protect the UI.
  }
  return tree;
}

/** Bump to invalidate every cached walkthrough tree on next read. The corpus
 *  teaching splice happens at GENERATION time, so trees generated before it
 *  would keep speaking corpus-free narration forever off the warm cache. */
// Bumped for the truncated-narration salvage + wider retry: lessons generated
// before it are cached with all-template ideas (the "repetitive, nothing like
// Naroditsky" narration) and must regenerate rather than serve that forever.
// BUMP THIS whenever the SHAPE of generated narration changes, not just its
// wording — a cached tree is replayed exactly as it was built, so a shipped
// improvement nobody can see is the same as no fix at all. 2026-08-01: arrows are now
// grounded in the teaching note and each ply is split into per-sentence
// segments so the board reveals in step with the voice. Both are baked in at
// generation time, so every tree cached before this rev still narrates the old
// way (David: "squares and arrows are still not appearing as they are being
// mentioned" — they were not, because his Alekhine came from cache).
// 2026-08-04: the corpus note now LEADS each beat instead of trailing it
// (David: "corpus notes are primary for teach me x opening"), and branch /
// extension beats splice the note text at all — previously their arrows were
// note-grounded while the prose never named what the arrows pointed at. Both
// are baked in at generation time, so without this bump every already-taught
// opening keeps narrating the old note-as-afterthought order off the cache.
// ONE bump covering the whole 2026-08-05 narration batch (spoken-register cap,
// move-recitation drop, variation-scope filter) — batched per the locked cost
// rule: every bump makes cached lessons regenerate and their TTS re-synthesise.
// Bumped for the authored-prose tier: the splice order changed (corpus →
// HAND-WRITTEN → generated), and beats bake at generation time, so a cached
// tree would serve the old order forever.
//
// 🔒 AND BUMPED AGAIN, BECAUSE THE FIRST BUMP SHIPPED WITH THE TIER HALF DEAD.
// The authored lookup matched opening names raw, so the 18 British-spelled
// entries in repertoire.json ("French Defence", "Caro-Kann Defence") never
// resolved. Every lesson generated during that window cached at THIS revision
// — correct rev, missing teaching — and the fix could not reach a single one
// of them, because the cache only regenerates when the revision MOVES. A
// prod run confirmed it: the French Exchange lesson spoke 79 lines and not
// one of them was the hand-written prose that had been repaired hours earlier.
//
// The general rule, which cost a build to learn: a fix to what generation
// PRODUCES is invisible to every already-generated lesson until this string
// changes. Shipping the code is not shipping the behaviour.
// …and bumped a THIRD time, for the same reason as the second, caught on a
// session-end reread. The moves-first resolution and the introduction window
// both changed what PASS 1 produces, and neither moved this string — so every
// lesson cached at the '-spelling' rev keeps its dead-tier prose forever while
// the audits (fresh browser, cold cache, always regenerating) show green.
// One bump batching both fixes, per the locked cost rule.
// Bumped for the two-beat cap + the spoken-register arrows: beats bake at
// GENERATION time, so a cached tree would keep serving three utterances per move
// and no arrows on spoken-form moves forever. ONE bump for both changes — a
// gen-rev bump regenerates every lesson's prose into new strings, which miss the
// /api/tts clip cache and re-synthesise, so they are batched per deploy.
// 2026-09-24 (WO-TEACH-02): the refuted-alternative beat now states its real
// share and source (never "most" on a 1% stray — cached trees could still say
// so), a 10% floor, the line as proof, and rotated DNA stems. ONE bump.
// 2026-10-07 (one-coach P2, census group 6): the computed ply beat now reads
// the previous move (a recapture is "taking back", never "winning"), names an
// even capture as a trade, stops calling 1.e4 a loosened king and a pawn or a
// retreat "developing". ONE bump for the branch — batch any later beat change
// into it before the deploy.
// The value lives in the leaf `walkthroughGenRev` so the shared cache can read
// it without importing the generator; the history above stays here.
export { WALKTHROUGH_GEN_REV } from './walkthroughGenRev';
import { WALKTHROUGH_GEN_REV } from './walkthroughGenRev';

export async function getCachedOpening(
  name: string,
): Promise<WalkthroughTree | null> {
  try {
    const typed = normalizeOpeningName(name);
    let normalized = typed;
    let cached = await db.cachedOpenings.get(normalized);
    if (!cached) {
      // Resolve the phrasing to the row the lesson is really filed under. This
      // is what makes a brand-new phrasing hit — "caro kann" finding what "the
      // caro" built — instead of paying the ~60s rebuild again.
      const resolvedKey = canonicalCacheKey(name);
      if (resolvedKey !== typed) {
        cached = await db.cachedOpenings.get(resolvedKey);
        if (cached) normalized = resolvedKey;
      }
    }
    if (!cached) {
      // Belt and braces for rows written before canonical keying, and for names
      // the resolver cannot place (constructed matchups, face-mode counters).
      const alias = await db.meta.get(aliasKey(typed));
      const target = typeof alias?.value === 'string' ? alias.value : '';
      if (target && target !== typed) {
        cached = await db.cachedOpenings.get(target);
        if (cached) normalized = target;
      }
    }
    if (!cached) {
      // Audit-instrumentation phase-1 (2026-05-19): per-cache-lookup
      // hit/miss event. Generation is the most expensive operation in
      // the app; cache hit rate matters. Without this audit we can't
      // see how often a "lesson" call is fresh gen vs cached.
      void logAppAudit({
        kind: 'opening-cache-miss',
        category: 'subsystem',
        source: 'openingGenerator.getCachedOpening',
        summary: `cache miss: "${name}" → fresh generation`,
        details: JSON.stringify({ name, normalized }),
      });
      return null;
    }
    // Generator-revision gate: a tree generated before the current pipeline
    // (e.g. pre-dating the deterministic teaching splice) must not survive on
    // the warm cache — evict it so the next request regenerates.
    if (cached.genRev !== WALKTHROUGH_GEN_REV) {
      void logAppAudit({
        kind: 'opening-cache-invalidated',
        category: 'subsystem',
        source: 'openingGenerator.getCachedOpening',
        summary: `cache invalidated: "${name}" — genRev ${cached.genRev ?? '(none)'} != ${WALKTHROUGH_GEN_REV}`,
        details: JSON.stringify({ name, normalized }),
      });
      await db.cachedOpenings.delete(normalized);
      return null;
    }
    // Sanity-check the cached tree before returning. If illegal SANs
    // were saved before the tree-legality gate existed, evict the
    // record so the next request goes through fresh generation.
    const issues = validateTreeMoveLegality(cached.tree);
    const errors = issues.filter((i) => i.severity === 'error');
    if (errors.length > 0) {
      void logAppAudit({
        kind: 'dexie-error',
        category: 'subsystem',
        source: 'openingGenerator.getCachedOpening',
        summary: `evicting broken cached tree for "${name}" — ${errors.length} legality errors`,
        details: errors.slice(0, 3).map((e) => e.message).join('; '),
      });
      void logAppAudit({
        kind: 'opening-cache-invalidated',
        category: 'subsystem',
        source: 'openingGenerator.getCachedOpening',
        summary: `cache invalidated: "${name}" — broken tree evicted`,
        details: JSON.stringify({ name, normalized, errorCount: errors.length }),
      });
      await db.cachedOpenings.delete(normalized);
      return null;
    }
    // Repair the stage arrays at the boundary (see sanitizeTreeStages) —
    // a legacy cached tree can carry a malformed concepts/findMove/drill/
    // punish entry that would crash a downstream picker/render.
    sanitizeTreeStages(cached.tree);
    // Stamp the key on the way OUT too, so a tree served from a row written
    // before `cacheOpening` started stamping still knows where it lives. A
    // warm cache long outlives a deploy; without this the trap-stage hang
    // would simply persist for anyone already holding an old row.
    cached.tree.cacheKey = normalized;
    void logAppAudit({
      kind: 'opening-cache-hit',
      category: 'subsystem',
      source: 'openingGenerator.getCachedOpening',
      summary: `cache hit: "${name}" (${cached.tree.openingName}, generated ${new Date(cached.generatedAt).toISOString().slice(0, 10)})`,
      details: JSON.stringify({
        name,
        normalized,
        cachedName: cached.tree.openingName,
        cachedEco: cached.eco,
        generatedAt: cached.generatedAt,
        ageMs: Date.now() - cached.generatedAt,
      }),
    });
    return cached.tree;
  } catch {
    return null;
  }
}

/** Persist a generated tree to Dexie so the second visit is instant. */
/** THE ONE SELECTOR's read of a taught line (unified-coach N1/N2) as the
 *  serializable `tree.teaching` facts. Every WalkthroughTree builder in this
 *  module calls this — the LLM-narrated main path AND the DB-only fallback —
 *  so a tree never ships without its thesis / moments / thread / need plies.
 *  Never throws: a line the selector cannot read yields undefined. */
function teachingForLine(sans: readonly string[], studentSide: 'white' | 'black', student?: import('./needScore').StudentNeedContext): WalkthroughTree['teaching'] {
  try {
    const plies = pliesFromSans(sans);
    if (plies.length === 0) return undefined;
    return summarizeTeaching(selectTeaching({ plies, studentColor: studentSide, kind: 'line', surface: 'teach', student }));
  } catch {
    return undefined;
  }
}

/** The tree's main line — root → first child at every node — as SANs. */
function mainLineSans(tree: WalkthroughTree): string[] {
  const out: string[] = [];
  let node: WalkthroughTreeNode | undefined = tree.root;
  const guard = new Set<WalkthroughTreeNode>();
  while (node && !guard.has(node)) {
    guard.add(node);
    const next: WalkthroughTreeNode | undefined = node.children[0]?.node;
    if (!next?.san) break;
    out.push(stripSanAnnotations(next.san));
    node = next;
  }
  return out;
}

export async function cacheOpening(
  name: string,
  tree: WalkthroughTree,
): Promise<void> {
  try {
    if (tree.narrationFallback || tree.explorerIncomplete) {
      void logAppAudit({
        kind: 'opening-cache-invalidated',
        category: 'subsystem',
        source: 'openingGenerator.cacheOpening',
        summary: tree.narrationFallback
          ? `refusing to cache "${name}" — template-fallback narration (regen next ask)`
          : `refusing to cache "${name}" — the games database was unreachable mid-build (regen next ask)`,
      });
      return;
    }
    // STAMP THE SELECTOR'S TEACHING ON EVERY CACHED TREE (unified-coach N1/N2).
    // Trees reach the cache from several builders — the LLM-narrated main
    // path, the DB-only fallback, the STATIC registry (vienna.ts & co.), a
    // shared tree — and only the generator paths compute `teaching` up front.
    // The cache is the ONE chokepoint every tree passes, so a tree that
    // arrives without it gets the selector's read of its main line here.
    if (!tree.teaching) {
      const sans = mainLineSans(tree);
      const t = sans.length > 0 ? teachingForLine(sans, tree.studentSide ?? 'white') : undefined;
      if (t) tree.teaching = t;
    }
    // STAMP THE CACHE KEY ON THE TREE (David 2026-08-04 — the trap-stage hang).
    //
    // A tree is cached under the key the CALLER resolved ("Vienna"), while the
    // tree's own `openingName` is the canonical line it ended up teaching
    // ("Vienna Game"). Anything later wanting to re-read this entry — chiefly
    // `mergeStagesFromCache`, picking up background-generated stages — was
    // looking it up by `openingName` and missing entirely. The stages really
    // were written ("merged punish (5 entries) into cached \"Vienna\"") and the
    // surface really did wait forever, because it was reading a different row.
    //
    // Carrying the key on the tree makes the round trip closed: whoever holds
    // the tree knows exactly where it lives, regardless of which of the six
    // cacheOpening call sites wrote it or what name they used.
    // Stamped in PLACE, deliberately: the caller hands this exact tree to
    // `startWalkthrough` right after caching it, so the running walkthrough
    // must carry the key too — a stamped copy in Dexie would leave the live
    // tree unable to find its own row.
    // File under the OPENING, not the phrasing (see `canonicalCacheKey`), and
    // leave a pointer from what the student typed so the next phrasing of the
    // same ask lands on the row instead of rebuilding it.
    const typedKey = normalizeOpeningName(name);
    const normalizedName = canonicalCacheKey(name, tree);
    tree.cacheKey = normalizedName;
    if (typedKey && typedKey !== normalizedName) {
      await db.meta.put({ key: aliasKey(typedKey), value: normalizedName });
    }
    const record: CachedOpening = {
      normalizedName,
      displayName: tree.openingName,
      eco: tree.eco,
      tree,
      generatedAt: Date.now(),
      genRev: WALKTHROUGH_GEN_REV,
    };
    await db.cachedOpenings.put(record);
  } catch (err) {
    void logAppAudit({
      kind: 'dexie-error',
      category: 'subsystem',
      source: 'openingGenerator.cacheOpening',
      summary: `failed to cache "${name}"`,
      details: err instanceof Error ? err.message : String(err),
    });
  }
}

/** Result of a generation attempt. */
interface GenerationResult {
  ok: boolean;
  tree?: WalkthroughTree;
  /** Reason for failure when ok=false. */
  reason?: string;
  /** Validation issues if any (even on success — warnings only). */
  issues?: string;
}

/** Normalize SANs on a stage payload (one of concepts / findMove /
 *  drill / punish). Mutates in place. Returns count. */
function normalizeStageSans(
  stage: 'concepts' | 'findMove' | 'drill' | 'punish',
  data: unknown[],
): number {
  let touched = 0;
  const strip = (s: string): string => {
    const stripped = stripSanAnnotations(s);
    if (stripped !== s) touched += 1;
    return stripped;
  };
  if (stage === 'findMove') {
    for (const q of data as { path?: string[]; candidates?: { san: string }[] }[]) {
      if (q.path) q.path = q.path.map(strip);
      if (q.candidates) {
        for (const c of q.candidates) c.san = strip(c.san);
      }
    }
  } else if (stage === 'drill') {
    for (const line of data as { moves?: string[] }[]) {
      if (line.moves) line.moves = line.moves.map(strip);
    }
  } else if (stage === 'punish') {
    for (const lesson of data as {
      setupMoves?: string[];
      inaccuracy?: string;
      punishment?: string;
      distractors?: { san: string }[];
      followup?: { san: string }[];
    }[]) {
      if (lesson.setupMoves) lesson.setupMoves = lesson.setupMoves.map(strip);
      if (typeof lesson.inaccuracy === 'string') lesson.inaccuracy = strip(lesson.inaccuracy);
      if (typeof lesson.punishment === 'string') lesson.punishment = strip(lesson.punishment);
      if (lesson.distractors) {
        for (const d of lesson.distractors) d.san = strip(d.san);
      }
      if (lesson.followup) {
        for (const f of lesson.followup) f.san = strip(f.san);
      }
    }
  } else if (stage === 'concepts') {
    for (const q of data as { path?: string[] }[]) {
      if (q.path) q.path = q.path.map(strip);
    }
  }
  return touched;
}

// ───────────────────────────────────────────────────────────────────
// STAGE REPAIR — drop bad individual entries instead of failing whole
// stages. The LLM produces 5 punish lessons; if 1 has an illegal SAN,
// we want to keep the other 4, not throw the entire stage away.
//
// Production audit (build 23c484d) showed the Pirc punish stage being
// discarded wholesale due to 6 errors — but really only 2-3 lessons
// were broken; the others were fine. The user wants ANY opening they
// pick to "just work," so per-stage all-or-nothing rejection has to go.
// ───────────────────────────────────────────────────────────────────

interface StageRepairReport {
  /** Entries dropped because they were unsalvageable. */
  dropped: number;
  /** Entries mutated to fix recoverable issues. */
  fixed: number;
  /** Per-action notes for audit logging. */
  notes: string[];
}

/** Try a SAN sequence from a starting position; return the resulting
 *  Chess instance if every move is legal, else null. */
function replayAll(sans: string[], startFen?: string): Chess | null {
  const c = startFen ? new Chess(startFen) : new Chess();
  for (const san of sans) {
    try {
      c.move(stripSanAnnotations(san));
    } catch {
      return null;
    }
  }
  return c;
}

/** Concepts repair:
 *  - single-select with 2+ correct → promote to multiSelect (LLM
 *    intended multi-correct; preserves the question)
 *  - 0 correct → drop (no salvage)
 *  - 0 choices → drop
 *  - illegal path → strip the path (question still works as
 *    starting-position MC) */
export function repairConceptsStage(
  data: ConceptCheckQuestion[],
  /** The tree's own start position, so a question carrying NO path is still
   *  board-gated against the opening it belongs to. Without this the gate had
   *  a hole: path-less questions were checked against nothing at all. */
  startFen?: string,
  /** The taught line's SANs. A concept question EXPLAINS the opening, so its
   *  prose ranges over the whole line — see `gradeNarrationAcrossLine`. Given
   *  these, a claim is judged against every position the line passes through
   *  instead of one snapshot where most of the pieces it names do not exist
   *  yet. Without them the behaviour is unchanged. */
  lineSans?: readonly string[],
): { kept: ConceptCheckQuestion[]; report: StageRepairReport } {
  // Every position the taught line passes through, computed once.
  const linePositions: string[] = [];
  if (lineSans && lineSans.length > 0) {
    const walker = startFen ? new Chess(startFen) : new Chess();
    linePositions.push(walker.fen());
    for (const san of lineSans) {
      try {
        walker.move(stripSanAnnotations(san));
      } catch {
        break;
      }
      linePositions.push(walker.fen());
    }
  }
  const kept: ConceptCheckQuestion[] = [];
  const report: StageRepairReport = { dropped: 0, fixed: 0, notes: [] };
  for (let i = 0; i < data.length; i += 1) {
    const q = data[i];
    if (!q.choices || q.choices.length === 0) {
      report.dropped += 1;
      report.notes.push(`concepts[${i}]: dropped — no choices`);
      continue;
    }
    const correctCount = q.choices.filter((c) => c.correct).length;
    if (correctCount === 0) {
      report.dropped += 1;
      report.notes.push(`concepts[${i}]: dropped — no correct choice`);
      continue;
    }
    if (!q.multiSelect && correctCount > 1) {
      q.multiSelect = true;
      report.fixed += 1;
      report.notes.push(
        `concepts[${i}]: promoted to multiSelect (had ${correctCount} correct)`,
      );
    }
    // Default to the opening's own position; a path just moves us deeper.
    let atFen: string | null = startFen ?? new Chess().fen();
    if (q.path && q.path.length > 0) {
      const replayed = replayAll(q.path, startFen);
      if (!replayed) {
        const droppedPath = q.path.join(' ');
        q.path = [];
        report.fixed += 1;
        report.notes.push(`concepts[${i}]: stripped illegal path "${droppedPath}"`);
      } else {
        atFen = replayed.fen();
      }
    }
    // Board-claim gate the quiz prose, the same way findMove and punish are
    // gated. Concepts was the ONE stage with no board gate at all, which is
    // what `voiceFacts.containmentTripwire` kept catching on David's device
    // (2026-07-31: squares d2/d8/c8/d7 and a2 introduced with no grounding) —
    // a quiz could name a square that isn't what's on the board.
    // A question with its OWN path points at a specific position, so it is
    // graded there. A path-LESS question explains the opening as a whole and is
    // graded across the line — the root cause of 22 true sentences being
    // deleted in a single lesson (David 2026-08-01).
    const scope = q.path && q.path.length > 0 ? [atFen] : (linePositions.length > 0 ? linePositions : [atFen]);
    const fens = scope.filter((f): f is string => !!f);
    if (fens.length > 0) {
      q.prompt = gradeNarrationAcrossLine(q.prompt, fens, 'openingGenerator.concepts') || q.prompt;
      for (const c of q.choices) {
        c.text = gradeNarrationAcrossLine(c.text, fens, 'openingGenerator.concepts') || c.text;
        if (c.explanation) {
          c.explanation = gradeNarrationAcrossLine(c.explanation, fens, 'openingGenerator.concepts') || c.explanation;
        }
      }
    }
    kept.push(q);
  }
  return { kept, report };
}

/** FindMove repair:
 *  - illegal path → drop (the position can't be reached, no salvage)
 *  - illegal candidate SAN → drop just that candidate
 *  - 0 correct candidates after pruning → drop
 *  - 2+ correct candidates → keep only first as correct, mark rest false
 *  - <2 candidates remaining → drop (MC needs at least 2 options) */
export function repairFindMoveStage(
  data: FindMoveQuestion[],
): { kept: FindMoveQuestion[]; report: StageRepairReport } {
  const kept: FindMoveQuestion[] = [];
  const report: StageRepairReport = { dropped: 0, fixed: 0, notes: [] };
  for (let i = 0; i < data.length; i += 1) {
    const q = data[i];
    const replay = replayAll(q.path ?? []);
    if (!replay) {
      report.dropped += 1;
      report.notes.push(`findMove[${i}]: dropped — illegal path`);
      continue;
    }
    const fen = replay.fen();
    // Filter candidates by SAN legality from the path FEN.
    const validCandidates = q.candidates.filter((c) => {
      const probe = new Chess(fen);
      try {
        probe.move(stripSanAnnotations(c.san));
        return true;
      } catch {
        return false;
      }
    });
    const droppedCands = q.candidates.length - validCandidates.length;
    if (droppedCands > 0) {
      report.fixed += 1;
      report.notes.push(
        `findMove[${i}]: dropped ${droppedCands} illegal candidate(s)`,
      );
    }
    if (validCandidates.length < 2) {
      report.dropped += 1;
      report.notes.push(
        `findMove[${i}]: dropped — only ${validCandidates.length} valid candidate(s) after pruning`,
      );
      continue;
    }
    // Enforce exactly-one-correct.
    const correctIndices = validCandidates
      .map((c, idx) => (c.correct ? idx : -1))
      .filter((idx) => idx >= 0);
    if (correctIndices.length === 0) {
      report.dropped += 1;
      report.notes.push(`findMove[${i}]: dropped — no correct candidate`);
      continue;
    }
    if (correctIndices.length > 1) {
      // Keep first as correct; mark rest false.
      for (let j = 1; j < correctIndices.length; j += 1) {
        validCandidates[correctIndices[j]].correct = false;
      }
      report.fixed += 1;
      report.notes.push(
        `findMove[${i}]: kept first of ${correctIndices.length} correct candidates`,
      );
    }
    // Board-claim gate the prose: the prompt against the question FEN,
    // each candidate's label+explanation against the FEN AFTER its move
    // (that's the position the explanation describes).
    q.prompt = gradeNarrationText(q.prompt, fen, 'openingGenerator.findMove') ?? q.prompt;
    for (const c of validCandidates) {
      let afterFen = fen;
      try {
        const probe = new Chess(fen);
        probe.move(stripSanAnnotations(c.san));
        afterFen = probe.fen();
      } catch { /* keep fen */ }
      c.label = gradeNarrationText(c.label, afterFen, 'openingGenerator.findMove') ?? c.label;
      c.explanation = gradeNarrationText(c.explanation, afterFen, 'openingGenerator.findMove') ?? c.explanation;
    }
    q.candidates = validCandidates;
    kept.push(q);
  }
  return { kept, report };
}

/** Drill repair:
 *  - empty moves → drop
 *  - line illegal at move N → if N >= 4 plies, truncate (still useful
 *    as a partial drill); else drop entirely */
export function repairDrillStage(
  data: DrillLine[],
): { kept: DrillLine[]; report: StageRepairReport } {
  const kept: DrillLine[] = [];
  const report: StageRepairReport = { dropped: 0, fixed: 0, notes: [] };
  for (let i = 0; i < data.length; i += 1) {
    const line = data[i];
    if (!line.moves || line.moves.length === 0) {
      report.dropped += 1;
      report.notes.push(`drill[${i}]: dropped — empty moves`);
      continue;
    }
    // Walk move-by-move; find the longest legal prefix.
    const c = new Chess();
    let legalUpTo = 0;
    for (let j = 0; j < line.moves.length; j += 1) {
      try {
        c.move(stripSanAnnotations(line.moves[j]));
        legalUpTo = j + 1;
      } catch {
        break;
      }
    }
    if (legalUpTo === line.moves.length) {
      kept.push(line);
      continue;
    }
    if (legalUpTo >= 4) {
      const dropped = line.moves.length - legalUpTo;
      line.moves = line.moves.slice(0, legalUpTo);
      report.fixed += 1;
      report.notes.push(
        `drill[${i}]: truncated last ${dropped} illegal move(s)`,
      );
      kept.push(line);
    } else {
      report.dropped += 1;
      report.notes.push(
        `drill[${i}]: dropped — only ${legalUpTo} legal move(s) before illegal SAN`,
      );
    }
  }
  return { kept, report };
}

/** Punish repair (most complex — multi-part lesson with several
 *  SAN fields). Drop policy:
 *  - illegal setupMoves / inaccuracy / punishment → drop the lesson
 *    (these are load-bearing; can't continue without them)
 *  - illegal individual distractor → drop just that distractor
 *  - 0 distractors remaining → drop the lesson (MC needs alternatives)
 *  - illegal followup move → truncate followup at the failing index */
/** Keep gated prose when anything survived; otherwise describe the move from
 *  the board. `gradeNarrationText` returns '' when it strips every sentence,
 *  which used to leave punish lessons silent (A3, David's 2026-07-31 log). */
function gatedOrComputed(
  gated: string | undefined,
  fenBefore: string,
  fenAfter: string,
  san: string,
): string {
  if (gated && gated.trim().length > 0) return gated;
  try {
    const c = new Chess(fenBefore);
    const mv = c.move(stripSanAnnotations(san));
    if (!mv) return '';
    return narrateContinuationMove(fenBefore, fenAfter, mv.san, mv.from, mv.to).say;
  } catch {
    return '';
  }
}

export function repairPunishStage(
  data: PunishLesson[],
): { kept: PunishLesson[]; report: StageRepairReport } {
  const kept: PunishLesson[] = [];
  const report: StageRepairReport = { dropped: 0, fixed: 0, notes: [] };
  for (let i = 0; i < data.length; i += 1) {
    const lesson = data[i];
    // Resolve the setup FEN. Puzzle-DB-derived lessons carry an
    // explicit setupFen; LLM-emitted lessons replay setupMoves from
    // the standard start. Either way we end up with a single FEN to
    // probe the inaccuracy / punishment / distractors against.
    let setupFen: string;
    if (lesson.setupFen) {
      try {
        setupFen = new Chess(lesson.setupFen).fen();
      } catch {
        report.dropped += 1;
        report.notes.push(`punish[${i}]: dropped — invalid setupFen`);
        continue;
      }
    } else {
      const setupChess = replayAll(lesson.setupMoves ?? []);
      if (!setupChess) {
        report.dropped += 1;
        report.notes.push(`punish[${i}]: dropped — illegal setupMoves`);
        continue;
      }
      setupFen = setupChess.fen();
    }
    // Apply inaccuracy to get the post-inaccuracy FEN.
    let postInaccuracyFen: string;
    try {
      const probe = new Chess(setupFen);
      probe.move(stripSanAnnotations(lesson.inaccuracy));
      postInaccuracyFen = probe.fen();
    } catch {
      report.dropped += 1;
      report.notes.push(
        `punish[${i}]: dropped — illegal inaccuracy "${lesson.inaccuracy}"`,
      );
      continue;
    }
    // Apply punishment to get the post-punish FEN.
    let postPunishFen: string;
    try {
      const probe = new Chess(postInaccuracyFen);
      probe.move(stripSanAnnotations(lesson.punishment));
      postPunishFen = probe.fen();
    } catch {
      report.dropped += 1;
      report.notes.push(
        `punish[${i}]: dropped — illegal punishment "${lesson.punishment}"`,
      );
      continue;
    }
    // Filter distractors.
    const validDistractors = (lesson.distractors ?? []).filter((d) => {
      const probe = new Chess(postInaccuracyFen);
      try {
        probe.move(stripSanAnnotations(d.san));
        return true;
      } catch {
        return false;
      }
    });
    const droppedDist = (lesson.distractors?.length ?? 0) - validDistractors.length;
    if (droppedDist > 0) {
      report.fixed += 1;
      report.notes.push(`punish[${i}]: dropped ${droppedDist} illegal distractor(s)`);
    }
    if (validDistractors.length === 0) {
      report.dropped += 1;
      report.notes.push(
        `punish[${i}]: dropped — 0 valid distractors after pruning (MC needs alternatives)`,
      );
      continue;
    }
    lesson.distractors = validDistractors;
    // Truncate followup at first illegal move.
    if (lesson.followup && lesson.followup.length > 0) {
      const probe = new Chess(postPunishFen);
      let legalUpTo = 0;
      for (let j = 0; j < lesson.followup.length; j += 1) {
        try {
          probe.move(stripSanAnnotations(lesson.followup[j].san));
          legalUpTo = j + 1;
        } catch {
          break;
        }
      }
      if (legalUpTo < lesson.followup.length) {
        const dropped = lesson.followup.length - legalUpTo;
        lesson.followup = lesson.followup.slice(0, legalUpTo);
        report.fixed += 1;
        report.notes.push(`punish[${i}]: truncated ${dropped} illegal followup move(s)`);
      }
    }
    // Shared narration gate on the punish prose: whyBad describes the
    // position AFTER the inaccuracy, whyPunish the position AFTER the
    // punishment — drop any board-false sentence against those exact FENs.
    // When the gate strips EVERY sentence it returns '' — and `?? x` doesn't
    // catch an empty string, so the lesson shipped with NO narration at all
    // (eight of these in David's 2026-07-31 device log, all `kept: ""`).
    // Empty beats wrong, but a computed board-true line beats empty: the same
    // per-move fact composer the play-out uses can always describe the move
    // that was actually played, from the position it was played in.
    lesson.whyBad = gatedOrComputed(
      gradeNarrationText(lesson.whyBad, postInaccuracyFen, 'openingGenerator.punish'),
      setupFen, postInaccuracyFen, lesson.inaccuracy,
    ) || lesson.whyBad;
    lesson.whyPunish = gatedOrComputed(
      gradeNarrationText(lesson.whyPunish, postPunishFen, 'openingGenerator.punish'),
      postInaccuracyFen, postPunishFen, lesson.punishment,
    ) || lesson.whyPunish;
    // Each distractor explanation describes the position AFTER that
    // distractor move; each followup idea the position after its move.
    for (const d of lesson.distractors) {
      let dFen = postInaccuracyFen;
      try { const p = new Chess(postInaccuracyFen); p.move(stripSanAnnotations(d.san)); dFen = p.fen(); } catch { /* keep */ }
      d.label = gradeNarrationText(d.label, dFen, 'openingGenerator.punish') ?? d.label;
      d.explanation = gradeNarrationText(d.explanation, dFen, 'openingGenerator.punish') ?? d.explanation;
    }
    if (lesson.followup && lesson.followup.length > 0) {
      const fp = new Chess(postPunishFen);
      for (const step of lesson.followup) {
        try { fp.move(stripSanAnnotations(step.san)); } catch { break; }
        step.idea = gradeNarrationText(step.idea, fp.fen(), 'openingGenerator.punish') ?? step.idea;
      }
    }
    kept.push(lesson);
  }
  return { kept, report };
}

/** Extract the destination square from a SAN string. Returns null
 *  for castle moves (special — no single dest). Strips check/mate
 *  marks and promotion suffixes before matching the trailing square.
 *  Used by repairNarrationArrows to detect "this arrow just shows
 *  the move that's already animating." */
function sanDestSquare(san: string): string | null {
  if (san === 'O-O' || san === 'O-O-O' || san === '0-0' || san === '0-0-0') {
    return null;
  }
  const stripped = san.replace(/[+#!?]+$/, '');
  const m = stripped.match(/([a-h][1-8])(?:=[QRBN])?$/);
  return m ? m[1] : null;
}

/** Drop narration arrows that are redundant or invalid:
 *  - from === to (LLM no-op "highlight this square" gestures —
 *    Hampe-Allgaier audit caught three of these failing validation)
 *  - to === the move's destination square (the move is already
 *    animating from start→dest; an arrow drawn at that same dest
 *    just clutters the board — production audit (build bdc447a)
 *    caught Bishop's Opening drawing a green arrow on Bc4 showing
 *    the bishop's destination square it was just animated TO).
 *  Mutates in place. Returns the count dropped. */
export function repairNarrationArrows(tree: WalkthroughTree): number {
  let dropped = 0;
  function walk(node: WalkthroughTreeNode): void {
    if (node.narration && node.san !== null) {
      const dest = sanDestSquare(node.san);
      for (const seg of node.narration) {
        if (seg.arrows) {
          const before = seg.arrows.length;
          seg.arrows = seg.arrows.filter((a) => {
            if (a.from === a.to) return false;
            // The ORANGE played-move trail deliberately ends on the move's
            // destination — that's the opening-tab trail arrow (David
            // 2026-07-31). Keep it; the redundancy rule below is for
            // vision arrows only.
            if (a.color === 'orange') return true;
            // Drop arrows where the END is the move's destination
            // (showing where the piece just moved TO). Note: arrows
            // FROM the destination toward another square (e.g.
            // c4→f7 to show "now this bishop eyes f7") are kept —
            // those convey new information beyond the move itself.
            if (dest && a.to === dest) return false;
            return true;
          });
          dropped += before - seg.arrows.length;
        }
      }
    }
    for (const child of node.children) {
      walk(child.node);
    }
  }
  walk(tree.root);
  return dropped;
}

/** Strip provably-false board-fact sentences from every node's SPOKEN
 *  narration (idea / shortIdea / each narration segment text), validated
 *  against the position AFTER that node's move — replayed deterministically
 *  from the standard start. Closes the Learn-walkthrough hole: this
 *  DB-narration generator writes the per-move prose with the LLM and it was
 *  never board-checked at runtime, so a claim like "the knight on f6" with
 *  no knight on f6 shipped straight to the student. ONLY provably-false
 *  piece-on-square / pin-geometry claims are dropped; positional phrasing
 *  ("shoring up d5") is the idea-frontier and is left untouched. Returns the
 *  count of sentences dropped. */
/** THE GROUNDED ARROW SOURCE for one ply (G0 — David 2026-08-01: "it shouldn't
 *  decide. the narrations are grounded in the notes. whatever the notes say
 *  about squares are what get arrows").
 *
 *  Arrows used to be scraped off the MODEL's finished prose, which left the
 *  choice of what to point at with the model: mention a square and it gets an
 *  arrow, stay quiet and it doesn't. That is the LLM deciding board content.
 *  The teaching note is what the narration is grounded in, so the note is what
 *  the arrows come from — computed in code, before the model speaks a word.
 *
 *  Returns the note's teaching text ALREADY graded against this ply's board
 *  (`gradeNarrationText` drops provably-false piece-on-square claims), or null
 *  when no note is taught at this position — an ungrounded ply has nothing but
 *  the prose to go on, and that fallback stays as it was.
 *
 *  `seenIds` keeps an opening-level note from re-arrowing every ply.
 *
 *  Exported for MEASUREMENT (`teachingCoverage.report.test`). Coverage has to be
 *  counted through this function rather than through the raw retrieval tiers:
 *  those say what the corpus COULD offer, while this says what a lesson actually
 *  splices — the dedupe and the board-truth grade both drop plies, and a report
 *  that skips them overstates by a factor of three. */
/** The first whole sentence of a passage, for the SUPPORTING beat of a ply.
 *  Narration speaks one sentence at a time, so an un-capped supporting passage
 *  turns one move into three or four utterances (David 2026-09-12: two beats per
 *  move, never three). Returns the input untouched when it is already one
 *  sentence, and never cuts mid-sentence. */
export function firstSentence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const [first] = splitSentences(trimmed);
  return first ?? trimmed;
}

export function noteArrowSourceAt(
  historySans: string[],
  fen: string,
  seenIds: Set<string>,
  openingName: string | null | undefined,
  /** The seat this lesson is taught from. REQUIRED — a voiced note's "you"
   *  belongs to the video's student, and served to the other side it becomes a
   *  claim about the opponent's pieces. See `noteSeatMatches`. */
  studentSide: 'white' | 'black' | null,
): string | null {
  try {
    // POSITION ONLY — move-prefix or transposition into this very FEN. This is
    // the contract documented at the splice site below, and for three days the
    // code did not honour it: a `supportNoteForPly` fallback reached notes by
    // OPENING-NAME token overlap, which asks nothing about the board. That put
    // teaching authored at a different position in front of the model to phrase
    // as if it described this move — the hallucination, upstream of every gate
    // (David 2026-08-04: "fix the package or how the position is chosen").
    //
    // `seenIds` goes IN rather than being checked on the way out: rejecting the
    // result here left 647 of 1,310 plies silent, because retrieval kept handing
    // back a note the lesson had already spoken and had no way to be asked for
    // the next one.
    const note = noteAtPosition(historySans, fen, openingName, studentSide, seenIds);
    if (!note) return null;
    // SPOKEN register, not the full beat. `teachingBeatText` concatenates
    // explains+teaches+plans (median 544 chars) and the splice then stacked
    // generated prose on top — ~130 spoken words for one move. David 2026-08-05:
    // "a bit too wordy … droned on with long strings of FENs which lost me."
    // `spokenBeatText` is explains-only, recitation sentences dropped, capped
    // at a sentence boundary; teaches/plans still reach the model via the
    // lesson-level teaching block.
    const graded = gradeNarrationText(spokenBeatText(note), fen, 'openingGenerator.noteArrows');
    if (!graded?.trim()) return null;
    seenIds.add(note.id);
    return graded;
  } catch {
    return null; // the corpus is a bonus, never a blocker
  }
}

/** The ply's arrows: the ORANGE trail on the move just played, plus GREEN
 *  vision arrows for the moves the GROUNDING SOURCE names.
 *
 *  `noteText` is the note that grounds this ply (null when none is taught
 *  here); `prose` is the narration actually spoken. The note wins whenever it
 *  exists — that is the whole G0 point, and it is why this takes both rather
 *  than a single pre-resolved string: the caller must not be able to quietly
 *  hand the prose in as if it were grounding. */
// 🔒 FOUR ARROWS IS THE CEILING; FIVE IS A WALK-OUT (David 2026-09-12: "If
// spoken sequences are 4 moves or longer play them out and snap back. 3 or less
// can get arrows? Or maybe 4 or less? And bump walkthrough to 5.").
//
// A beat's green arrows accumulate as its sentences are spoken, so a passage
// that recites a long calculation ends with every move of it on the board at
// once. Measured after the spoken-register fix taught this deriver to see
// "the queen to f3": 74 nodes crossed five arrows and one Alapin node drew
// SEVENTEEN — "if the king takes the knight, then h4, the king to g6, h5…"
// laid over a single position. That is not lead-the-eye, it is a diagram of a
// variation nobody can read.
//
// Above the ceiling the honest answer is to draw NOTHING and leave the line for
// the walk-out (play it out on the board, snap back) rather than truncate to an
// arbitrary first four — a half-drawn line teaches a line that does not exist.
export const MAX_GREEN_ARROWS_PER_PLY = 4;

export function groundedSegmentArrows(
  noteText: string | null,
  prose: string,
  move: { from: string; to: string; fen: string },
  /** The seat the lesson is taught from — who "you / your" is in the note and
   *  the prose. REQUIRED: "your knight to d5" is one side's move, and the
   *  arrow resolver never guesses which (`NarrationSides`). */
  studentSide: 'white' | 'black',
  /** The board before the move: an alternative to it ("Masters also play
   *  Bb5+ here") is drawn from there when its piece has not moved. */
  fenBefore: string | null = null,
): {
  // NonNullable, not the bare field type: the orange trail is unconditional, so
  // this can never return undefined arrows. Declaring the segment's OPTIONAL
  // shape here pushed a `| undefined` onto every caller, which had to guard
  // against a case the function cannot produce.
  arrows: NonNullable<NarrationSegmentType['arrows']>;
  source: 'note' | 'prose';
  /** Per GREEN arrow: the SAN it represents and where that move was mentioned
   *  in the source text. The offset is what lets a caller hand each arrow to
   *  the sentence that actually speaks it. The orange trail has no span — it is
   *  the move being played, not a mention. */
  spans: Array<{ from: string; to: string; san: string; index: number }>;
} {
  const source = noteText?.trim() ? 'note' : 'prose';
  // The beat LEADS with its note and the computed beat follows (`preferRaw`:
  // spoken as computed, no model in the loop), so when the spoken text carries
  // the note the whole spoken beat is grounded and is read for arrows — the
  // computed sentences after the note name moves too ("Masters also play Nf3
  // here", 2026-11-12: drew nothing because only the note was read).
  const text = source === 'note' && !prose.includes((noteText as string).trim()) ? (noteText as string) : (prose || (noteText ?? ''));
  // 'loose': neither a corpus note nor the computed beat is written to the
  // Watch courses' marker rule ("Black kicks the bishop with a6"), so a bare
  // move keeps the old order — the side to move, then the other. The dots,
  // where they are written, still mean Black's.
  const derivation = deriveNarrationArrows(
    text, move.fen, [{ from: move.from, to: move.to }], { marking: 'loose', student: studentSide }, fenBefore,
  );
  const all = derivation.arrows;
  // Over the ceiling: a SENTENCE that recites a LINE, not a couple of
  // candidate moves. The ceiling is per sentence because the beat reveals its
  // arrows sentence by sentence (`splitSegmentBySentence`): a beat that names
  // the masters' other moves in one sentence and their reply in the next never
  // has more than one sentence's arrows on the board. The orange trail still
  // marks the move being played; a recited line waits for the walk-out rather
  // than being dumped on one board.
  const bounds: number[] = [];
  let cursor = 0;
  for (const sentence of splitSentences(text)) {
    const at = text.indexOf(sentence, cursor);
    cursor = (at >= 0 ? at : cursor) + sentence.length;
    bounds.push(cursor);
  }
  const sentenceAt = (index: number): number => { const k = bounds.findIndex((end) => index < end); return k >= 0 ? k : bounds.length; };
  const perSentence = new Map<number, number>();
  for (const a of all) perSentence.set(sentenceAt(a.index), (perSentence.get(sentenceAt(a.index)) ?? 0) + 1);
  const derived = all.filter((a) => (perSentence.get(sentenceAt(a.index)) ?? 0) <= MAX_GREEN_ARROWS_PER_PLY);
  const again = derivation.rejected.filter((r) => r.reason === 'duplicate of an existing arrow');
  return {
    source,
    // A move named again in a later sentence is drawn with that sentence too
    // (the reader keeps one arrow per move; "Your c3 prepares d4 … after d4
    // you have the better game" lost the second d4, 2026-11-12).
    spans: [
      ...derived.map((a) => ({ from: a.from, to: a.to, san: a.san, index: a.index })),
      ...again.flatMap((r) => { const a = derived.find((d) => d.token === r.token); return a ? [{ from: a.from, to: a.to, san: a.san, index: r.index }] : []; }),
    ],
    arrows: [
      { from: move.from, to: move.to, color: 'orange' },
      ...derived.map((a) => ({ from: a.from, to: a.to, color: 'green' as const })),
    ],
  };
}

/** ONE beat builder for every move a lesson speaks — the spine, a branch's
 *  first move and its extension moves alike (marks sweep 2026-11-12: branch
 *  beats carried arrows from a short teaser and no highlights at all, so the
 *  opening theory they now speak named squares the board never lit). The
 *  arrows come from the grounding note when there is one, else from the
 *  spoken text; every square the spoken beat names is lit; the beat is split
 *  by sentence so each mark arrives with its words. */
export function beatSegments(
  noteText: string | null,
  text: string,
  move: { from: string; to: string; fen: string },
  fenBefore: string,
  studentSide: 'white' | 'black',
  shortText: string | undefined,
): NarrationSegmentType[] {
  const grounded = groundedSegmentArrows(noteText, text, move, studentSide, fenBefore);
  const arrowSource = grounded.source === 'note' ? (noteText as string) : text;
  const namedSquares = [...new Set([
    ...extractMentionedSquares(arrowSource).slice(0, MAX_CANDIDATE_HIGHLIGHTS),
    ...squaresNamedNotMoves(text, [move.fen, fenBefore]),
  ])].filter((sq) => sq !== move.to && sq !== move.from);
  const segment: NarrationSegmentType = { text, arrows: grounded.arrows };
  if (namedSquares.length > 0) segment.highlights = namedSquares.map((square) => ({ square, color: 'yellow' as const }));
  if (shortText) segment.shortText = shortText;
  return splitSegmentBySentence(segment, grounded.spans);
}

/** Split one ply's narration into per-SENTENCE segments, each carrying only the
 *  arrows that sentence names, so the board reveals in step with the voice.
 *
 *  The ORANGE trail rides every segment — it marks the move being played and
 *  must not blink out mid-beat. Green arrows are placed by the sentence their
 *  mention falls in; anything unplaceable rides the first segment rather than
 *  being dropped. A single-sentence beat returns exactly what it was handed. */
export function splitSegmentBySentence(
  segment: NarrationSegmentType,
  spans: Array<{ from: string; to: string; san: string; index: number }>,
): NarrationSegmentType[] {
  const sentences = splitSentences(segment.text);
  if (sentences.length <= 1) return [segment];

  const trail = (segment.arrows ?? []).filter((a) => a.color === 'orange');
  const green = (segment.arrows ?? []).filter((a) => a.color !== 'orange');
  const spansOf = new Map<string, number[]>();
  for (const sp of spans) spansOf.set(`${sp.from}-${sp.to}`, [...(spansOf.get(`${sp.from}-${sp.to}`) ?? []), sp.index]);

  // Character range of each sentence within the beat, walked in order so a
  // repeated sentence cannot resolve to the wrong occurrence.
  const bounds: Array<{ start: number; end: number }> = [];
  let cursor = 0;
  for (const sentence of sentences) {
    const at = segment.text.indexOf(sentence, cursor);
    const start = at >= 0 ? at : cursor;
    bounds.push({ start, end: start + sentence.length });
    cursor = start + sentence.length;
  }

  const sentencesOf = (key: string): number[] => {
    const at = spansOf.get(key);
    if (!at) return [0];
    const hits = at.map((idx) => bounds.findIndex((b) => idx >= b.start && idx < b.end)).map((h) => (h >= 0 ? h : 0));
    return [...new Set(hits)];
  };

  // Highlights follow their arrow's sentence when one names the same square,
  // so a yellow square lights up with the words that point at it.
  const highlights = segment.highlights ?? [];
  return sentences.map((text, i) => {
    const own = green.filter((a) => sentencesOf(`${a.from}-${a.to}`).includes(i));
    const out: NarrationSegmentType = { text, arrows: [...trail, ...own] };
    const mine = highlights.filter((h) => squaresInText(text).has(h.square));
    const leftovers = i === sentences.length - 1
      ? highlights.filter((h) => !sentences.some((sent) => squaresInText(sent).has(h.square)))
      : [];
    const combined = [...mine, ...leftovers];
    if (combined.length > 0) out.highlights = combined;
    // The short register and the flipped registers describe the WHOLE beat, so
    // they belong to its first segment only — repeating them per sentence would
    // speak the cue several times over.
    if (i === 0) {
      if (segment.shortText) out.shortText = segment.shortText;
      if (segment.textFlipped) out.textFlipped = segment.textFlipped;
      if (segment.shortTextFlipped) out.shortTextFlipped = segment.shortTextFlipped;
    }
    return out;
  });
}

export function repairForkLabels(tree: WalkthroughTree): number {
  let filled = 0;
  function walk(node: WalkthroughTreeNode): void {
    if (node.children.length > 1) {
      for (const child of node.children) {
        if (!child.label || !child.label.trim()) {
          child.label = child.node.san ?? '';
          filled += 1;
        }
        if (!child.forkSubtitle || !child.forkSubtitle.trim()) {
          // Derive from the child's first idea sentence — it's a coach
          // explanation so the first sentence usually states the plan.
          // Falls back to the SAN if the idea is empty.
          const idea = child.node.idea ?? '';
          const firstSentence = idea.split(/(?<=[.!?])\s/)[0]?.trim() ?? '';
          // Cap to keep the chip from getting unwieldy on the fork picker.
          const subtitle = firstSentence.length > 80
            ? firstSentence.slice(0, 79) + '…'
            : firstSentence;
          child.forkSubtitle = subtitle || (child.node.san ?? '—');
          filled += 1;
        }
      }
    }
    for (const child of node.children) {
      walk(child.node);
    }
  }
  walk(tree.root);
  return filled;
}

/** WHERE THE LESSON'S LINE LEADS (WO-STORY-MATRIX-01 P1-9c): the plan the
 *  games played from the middlegame the line reaches (`computedPlanAt`, the
 *  plan the opening's own page shows for the same line) — its break and its
 *  piece route, from the student's seat. A line whose games run out before a
 *  middlegame keeps the plain close. */
async function lessonPlanOutro(sans: readonly string[], side: 'white' | 'black', openingName: string): Promise<string> {
  const plain = 'Drill the moves to lock them in.';
  try {
    const plan = await computedPlanAt(sans, side, openingName, `lesson-plan-${openingName}`, { lookup: storedTreeAnswer });
    const title = plan?.title.replace(/\.$/, '').trim();
    if (!title) return plain;
    return `From here, the plan the strongest games show for your side: ${continueSentence(title)}. ${plain}`;
  } catch { return plain; }
}

/** Drop leafOutros keys that don't correspond to any actual leaf
 *  path in the tree. Production audit (build 998f5c4) caught
 *  "Pirc Defense: Austrian Attack" failing both gen attempts because
 *  two leafOutros keys referenced paths the LLM emitted in its outro
 *  draft but never built into the actual tree. The text is harmless
 *  metadata — orphan keys do nothing at runtime — but the validator
 *  was failing the WHOLE tree over them. Drop the orphans, keep the
 *  rest. Returns count of keys dropped. */
export function repairLeafOutros(tree: WalkthroughTree): number {
  if (!tree.leafOutros) return 0;
  const validLeafPaths = new Set<string>();
  function collect(node: WalkthroughTreeNode, path: string[]): void {
    const here = node.san !== null ? [...path, node.san] : path;
    if (node.children.length === 0) {
      validLeafPaths.add(here.join(' '));
      return;
    }
    for (const c of node.children) collect(c.node, here);
  }
  collect(tree.root, []);
  let dropped = 0;
  for (const key of Object.keys(tree.leafOutros)) {
    if (!validLeafPaths.has(key)) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- legitimate dynamic-key pruning of stale leaf outros.
      delete tree.leafOutros[key];
      dropped += 1;
    }
  }
  return dropped;
}

/** Walk the tree and prune any subtree rooted at an illegal SAN —
 *  keep the parent node but drop the bad child wrapper entirely.
 *  Production audit (build 59282db) caught "Italian Game:
 *  Blackburne-Kostić Gambit" failing because deep in a punish line
 *  the LLM emitted Be6 from a position where neither bishop could
 *  reach e6 (geometric hallucination). Rather than fail the whole
 *  tree over one bad branch, prune the bad branch and let the rest
 *  of the lesson ship. Returns count of subtrees pruned. */
export function repairTreeIllegalSubtrees(tree: WalkthroughTree): number {
  let pruned = 0;
  const startFen =
    tree.startFen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  function walk(node: WalkthroughTreeNode, parentFen: string): void {
    let currentFen = parentFen;
    if (node.san !== null) {
      const probe = new Chess(parentFen);
      try {
        probe.move(stripSanAnnotations(node.san));
      } catch {
        // Caller prunes — we never enter here directly. Children of an
        // illegal node can't be replayed because the FEN is unknown,
        // so dump them too.
        node.children = [];
        return;
      }
      currentFen = probe.fen();
    }
    // Drop child wrappers whose root SAN is illegal at currentFen, then
    // recurse into surviving children to prune deeper illegality.
    const kept: typeof node.children = [];
    for (const child of node.children) {
      const childSan = child.node.san;
      if (childSan === null) {
        kept.push(child);
        continue;
      }
      const probe = new Chess(currentFen);
      try {
        probe.move(stripSanAnnotations(childSan));
        kept.push(child);
      } catch {
        pruned += 1;
      }
    }
    node.children = kept;
    for (const child of node.children) {
      walk(child.node, currentFen);
    }
  }
  walk(tree.root, startFen);
  return pruned;
}

/** Catch-all content cleanup for the long tail of small validator
 *  errors that shouldn't fail an entire 30-60s LLM gen. Handles:
 *
 *  - Empty `idea` on a non-root node — fill with the SAN itself so
 *    the empty-idea + idea-mentions-SAN checks both pass. The lesson
 *    is shallower for that one move but doesn't fail the gen.
 *  - Empty `narration` array — delete the field (the validator says
 *    "omit the field instead" so we comply).
 *  - Empty narration segment text — drop the segment; if all
 *    segments were empty, delete the narration field entirely.
 *  - Invalid algebraic arrow.from / arrow.to / highlight.square —
 *    drop just that arrow / highlight. Validator only accepts a-h+1-8.
 *  - Empty `openingName` — fall back to the requested name.
 *  - Empty `eco` — fall back to "?" (the field is required to be
 *    non-empty but the LLM occasionally omits ECO for niche openings).
 *
 *  Returns aggregate counts so audit can spot patterns. */
export function repairTreeContent(
  tree: WalkthroughTree,
  requestedName: string,
): {
  ideasFilled: number;
  narrationsDropped: number;
  segmentsDropped: number;
  arrowsDropped: number;
  highlightsDropped: number;
  treeFieldsFilled: number;
} {
  const out = {
    ideasFilled: 0,
    narrationsDropped: 0,
    segmentsDropped: 0,
    arrowsDropped: 0,
    highlightsDropped: 0,
    treeFieldsFilled: 0,
  };
  const SQUARE_RE = /^[a-h][1-8]$/;
  // Tree-level fields.
  if (!tree.openingName.trim()) {
    tree.openingName = requestedName;
    out.treeFieldsFilled += 1;
  }
  if (!tree.eco.trim()) {
    tree.eco = '?';
    out.treeFieldsFilled += 1;
  }
  function walk(node: WalkthroughTreeNode): void {
    if (node.san !== null && !node.idea.trim()) {
      // The validator's empty-idea check is hard-error; the
      // mention-SAN check is a warning. Use a sentence-form template
      // with the SAN embedded so narration is at least readable
      // ("Bare SAN" was unusable — TTS would say just "e4" with no
      // context). Word count is low (~7 words) which still trips the
      // "short idea" warning, but warnings don't fail the gen.
      const piece = node.san[0];
      const isPiece = ['N', 'B', 'R', 'Q', 'K'].includes(piece);
      node.idea = isPiece
        ? `${node.san} continues development for ${node.movedBy ?? 'the side to move'}.`
        : `${node.san} — the standard reply in this line.`;
      out.ideasFilled += 1;
    }
    if (node.narration !== undefined) {
      // Drop empty-text segments; drop arrows/highlights with bad squares.
      const cleanSegs = [];
      for (const seg of node.narration) {
        if (!seg.text.trim()) {
          out.segmentsDropped += 1;
          continue;
        }
        if (seg.arrows) {
          const before = seg.arrows.length;
          seg.arrows = seg.arrows.filter(
            (a) => SQUARE_RE.test(a.from) && SQUARE_RE.test(a.to),
          );
          out.arrowsDropped += before - seg.arrows.length;
        }
        if (seg.highlights) {
          const before = seg.highlights.length;
          seg.highlights = seg.highlights.filter((h) =>
            SQUARE_RE.test(h.square),
          );
          out.highlightsDropped += before - seg.highlights.length;
        }
        cleanSegs.push(seg);
      }
      if (cleanSegs.length === 0) {
        delete node.narration;
        out.narrationsDropped += 1;
      } else {
        node.narration = cleanSegs;
      }
    }
    for (const child of node.children) walk(child.node);
  }
  walk(tree.root);
  return out;
}

/** Generate a walkthrough tree for the given opening name. Tries
 *  once; on validation failure, tries once more with the error
 *  messages fed back. Returns null on total failure. */
interface GenerateOpeningOptions {
  /** When 'face', the LLM is instructed to teach the OPPOSITE side
   *  the main-line counter against the named opening. The resulting
   *  tree's openingName will be the counter (e.g. "English Attack vs
   *  Najdorf"), not the original variation. Default 'learn'. */
  mode?: 'learn' | 'face';
  /** 'full' = the standard lesson with branch extensions to
   *  middlegame, post-walkthrough quiz / drill / punish stages, and
   *  longer per-move narrations. 'tour' = a quick playthrough — same
   *  spine + fork branches (so variation choice still works) but
   *  shorter narrations, shorter branch extensions, and no
   *  post-walkthrough stage gens. User: "Add a quick walk through
   *  mode from coach." Default 'full'. */
  pace?: 'full' | 'tour';
  /** When the caller ALREADY has the exact opening (e.g. the openings page
   *  handing a NON-built line to the coach), pass its identity here to build
   *  the walkthrough straight from these moves — bypassing name resolution,
   *  which filters out terminal-short lines (short namesakes like the Scandi
   *  Panov Transfer) and returns null for them. G3-safe: the moves come from
   *  the DB record, not the LLM. (David 2026-07-16.) */
  entryOverride?: TeachEntryOverride;
}

/** Minimal opening identity a caller can hand to `generateOpening` to skip
 *  name resolution — same shape `resolveOpeningEntry` returns. */
interface TeachEntryOverride {
  canonicalName: string;
  eco: string;
  moves: string[];
  /** The seat the line is taught from. REQUIRED: the caller holds the line,
   *  so it holds the seat — a reply or a trap named for the other side's
   *  opening must still say "you" to the student on the page, never to the
   *  side its NAME implies (WO-ALL-OPENINGS-01 O2). */
  studentSide: 'white' | 'black';
  /** Whether the corpus notes at each board lead its beats. REQUIRED: "teach
   *  me X opening" speaks them; a line built to show one thing (a trap played
   *  out) is narrated from the board alone, or the notes about the sound
   *  alternatives at each board drown the slip (§ CORPUS NOTES). */
  corpusNotes: boolean;
}

/** THE COMPUTED BEAT for one ply — G0 (WO-STANDARD-01 F1, 2026-09-22).
 *
 *  Until this date the per-ply idea, the intro, the branch teasers and the
 *  extension ideas were AUTHORED by the model: one structured call
 *  (`emit_walkthrough_narration`, 65k tokens, retried at 131k when the
 *  payload was cut short), fed a HOUSE VOICE prompt, a material ledger and
 *  the lesson-level teaching block, and baked into the cached tree forever.
 *  That was the highest-traffic teaching content in the app deciding its own
 *  chess. It is now `buildReviewMoveBriefing` in the present-tense `teach`
 *  register — the same computer the DB-only fallback below already spoke —
 *  seat-stamped to the student's side, replayed from the board, so a ply's
 *  beat cannot be a board lie and is identical with the provider dead. The
 *  corpus note still LEADS the beat and the computed beat fills behind it
 *  (PASS 1); the phrasing pass is the one chokepoint, `voiceFacts`. */
function computedPlyBeat(
  fenBefore: string,
  san: string,
  moverIsStudent: boolean,
  prev: PrevCaptureContext,
  voice: LessonVoice,
  /** The taught line after this move (what it sets up) and the move before
   *  it (what the other side is aiming at) — the three facts. */
  line: readonly string[] | null,
  theirLast: { fenBefore: string; san: string } | null,
  /** The engine's reads around the move, its cost inside them, and the move
   *  most players choose here instead — each null where the lesson has none. */
  reads: IntentReads | null,
  costCp: number | null,
  refuted: RefutedAlternative | null,
  /** The moves played before this one, from the lesson's start. */
  history: readonly string[],
): string {
  try {
    // Through the DNA door, with the lesson's own memory: an idea is taught
    // in full once and referred to after (David 2026-10-07: "teach me x has a
    // lot of repeated phrases" — 2,167 repeats over 25 lessons).
    return lessonThought({ ...thoughtSettings(writerFor('lesson')),
      fenBefore,
      san: stripSanAnnotations(san),
      prev,
      moverIsStudent,
      line: line ? line.map(stripSanAnnotations) : null,
      theirLast: theirLast ? { fenBefore: theirLast.fenBefore, san: stripSanAnnotations(theirLast.san) } : null,
      history: history.map(stripSanAnnotations),
      reads, costCp,
    }, voice, refuted);
  } catch {
    return '';
  }
}

/** The ≤8-word Brief-register cue for one ply, computed from the board. */
function computedPlyShort(
  fenBefore: string,
  fenAfter: string,
  san: string,
  from: string,
  to: string,
): string | undefined {
  try {
    const short = narrateContinuationMove(fenBefore, fenAfter, stripSanAnnotations(san), from, to).short.trim();
    return short || undefined;
  } catch {
    return undefined;
  }
}

/** PRIMARY gen path: build the walkthrough tree skeleton from the
 *  Lichess DB's canonical PGN (deterministic — moves are legal by
 *  DB construction, FENs are correct by chess.js replay), then ask
 *  the LLM for ONE short sentence per move plus an intro and outro.
 *  Same end-state as the legacy free-form tree gen but with all the
 *  failure modes structurally eliminated:
 *    - No invalid SANs (DB guarantees them).
 *    - No JSON tree shape errors (the schema is tiny + flat).
 *    - No truncation mid-tree (output is N short strings, not a
 *      deeply-nested tree).
 *    - Token usage is roughly N × 25 words, far smaller than the
 *      old 30-50K-char tree responses.
 *
 *  Returns null when the opening isn't in the DB (caller should
 *  fall through to the legacy free-form gen path). */
// Helper for sibling DB extensions (deep-dive forks) is in
// openingDetectionService — we use it here without re-importing the
// raw openings-lichess.json data.

async function generateOpeningFromDbNarration(
  name: string,
  pace: 'full' | 'tour' = 'full',
  /** Optional FACE-mode metadata. When provided, the resulting
   *  tree's studentSide is FLIPPED (the student plays the OPPOSITE
   *  side from the canonical opening — they're learning the counter,
   *  not the opening itself), and the openingName is prefixed with
   *  "Facing: " so the UI doesn't confuse it for a normal lesson.
   *  Caller passes the original opening's display name so the prose
   *  can frame the lesson as a counter to that opening. */
  faceContext?: { originalDisplayName: string },
  /** Skip name resolution when the caller already has the opening (option B —
   *  lets the coach teach terminal-short non-built lines the resolver hides). */
  entryOverride?: TeachEntryOverride,
): Promise<WalkthroughTree | null> {
  // Prefer the caller-supplied entry (the openings page already knows the exact
  // line); else the curated repertoire line (so a picker-chosen variation
  // matches the opening tab); else the ECO DB.
  const entry = entryOverride ?? resolveCuratedVariation(name) ?? resolveOpeningEntry(name);
  if (!entry || entry.moves.length === 0) return null;

  // Use the SHORTEST canonical PGN as the spine. The DB carries
  // multiple rows for popular openings at different depths (Najdorf
  // at 10/11/12/13/14 plies); the bare entry is the natural spine
  // and leaves the most room for fork branches at the end. The
  // longer-depth rows ARE valid lines but they're better surfaced
  // as DB-grounded deep-dive targets, not the default walkthrough.
  // Resolve the spine + deep-dive fork branches, GUARANTEEING the main
  // line reaches a middlegame in full pace (David 2026-07-15 — "doesn't
  // get me to the middle game"). See `resolveTeachSpine`: when the
  // shortest-canonical spine's forks don't carry the line past the
  // opening, it extends the spine itself to a middlegame terminus. The
  // extended plies are narrated by the same single Danya-voiced,
  // teaching-grounded LLM call below. Tour mode stays a quick taste.
  const spineResolution = resolveTeachSpine(entry.canonicalName, entry.moves, {
    extendToMiddlegame: pace !== 'tour',
    exactLine: entryOverride !== undefined,
  });
  const spineMoves = spineResolution.spineMoves;
  let rawBranches: ForkBranch[] = spineResolution.branches;
  if (spineResolution.extendedToMiddlegame) {
    void logAppAudit({
      kind: 'coach-surface-migrated',
      category: 'subsystem',
      source: 'openingGenerator.generateOpeningFromDbNarration',
      summary: `spine extended to middlegame for "${entry.canonicalName}" (${spineMoves.length} plies) — forks did not carry the main line past the opening`,
    });
  }

  // 2. THE STUDENT'S SEAT. In normal mode, derive from the canonical name.
  // In FACE mode the student plays the OPPOSITE side (they're learning the
  // counter to the named opening, not the opening itself), so flip.
  const baseStudentSide = entryOverride ? entryOverride.studentSide : inferStudentSideFromName(entry.canonicalName);
  const corpusNotes = entryOverride ? entryOverride.corpusNotes : true;
  const studentSide = faceContext
    ? (baseStudentSide === 'white' ? 'black' : 'white')
    : baseStudentSide;

  // ── THE GAMES DATABASE TEACHES WHERE THE OPENING DB STOPS (David
  // 2026-09-06: "ask the amateur database into coach teach X opening";
  // 2026-10-27: "We need to tie in the ability to look up the database and
  // teach from it" → "master is best, I want the same structure 'branches'
  // offered during the lesson"). A terminal-short line with NO curated branches
  // (the Mengarini is 1.e4 c5 2.a3 and nothing else) gets its fork tiles from
  // the masters' replies at its last position, each walked down the masters'
  // main line — the shape every curated lesson has. Full mode only; only when
  // the curated DB gave nothing to branch on AND the line is still short.
  let explorerIncomplete = false;
  // The games database built this lesson's branches; its intro says how those
  // games scored.
  let explorerBuilt = false;
  let explorerResults: string | null = null;
  if (
    pace !== 'tour' &&
    !spineResolution.extendedToMiddlegame &&
    rawBranches.length === 0 &&
    spineMoves.length < 12
  ) {
    try {
      const ex = await buildExplorerBranches(spineMoves.map(stripSanAnnotations), studentSide);
      explorerIncomplete = ex.incomplete;
      if (ex.branches.length > 0) {
        rawBranches = ex.branches;
        explorerBuilt = true;
        explorerResults = ex.results && ex.source ? resultsLine(ex.results, ex.source, studentSide) : null;
        void logAppAudit({
          kind: 'coach-surface-migrated',
          category: 'subsystem',
          source: 'openingGenerator.generateOpeningFromDbNarration',
          summary:
            `explorer-branched "${entry.canonicalName}" — ${ex.branches.length} ${ex.source} branch(es): ` +
            ex.branches.map((b) => `${b.label}(${b.count}/${b.totalGames})+${b.extensionMoves.length}`).join(' ') +
            (ex.incomplete ? ' [database unreachable mid-walk — not cached]' : ''),
        });
      }
    } catch {
      explorerIncomplete = true; // database unreachable — teach the short line, never cache it
    }
  }

  // 1. Replay the PGN, collect each move's SAN + post-move FEN.
  type Position = { san: string; fen: string; ply: number; movedBy: 'white' | 'black'; from: string; to: string };
  const positions: Position[] = [];
  const c = new Chess();
  for (let i = 0; i < spineMoves.length; i += 1) {
    let mv: Move;
    try {
      mv = c.move(stripSanAnnotations(spineMoves[i]));
    } catch {
      return null; // DB entry corrupt — extremely rare, abort
    }
    positions.push({
      san: spineMoves[i],
      fen: c.fen(),
      ply: i,
      movedBy: i % 2 === 0 ? 'white' : 'black',
      from: mv.from,
      to: mv.to,
    });
  }
  // (Heuristic threat/look-ahead arrows removed 2026-07-31 — walkthrough
  // segments now use the opening tab's grammar: orange played-move trail +
  // green mention arrows + yellow named squares. See the node build below.)

  // Tour mode caps branch extensions tighter so the lesson stays
  // snappy. Full mode runs each branch to the END of the Lichess DB
  // entry (no truncation — `findSiblingExtensionBranches` returns
  // every ply the DB carries); tour shortens to 3 plies so each
  // branch is a quick taste, not a deep walkthrough.
  const TOUR_EXT_CAP = 3;
  const branches: ForkBranch[] = pace === 'tour'
    ? rawBranches.map((b) => ({
        ...b,
        extensionMoves: b.extensionMoves.slice(0, TOUR_EXT_CAP),
      }))
    : rawBranches;

  // THE ENGINE'S READ AT EVERY PLY (WO-STORY-MATRIX-01 P1-9): one fan on the
  // board before each spine move, both seats, and one after the last — the
  // move's choices and every computer that weighs moves read it, and the next
  // ply's fan is this move's board-after read. Until this the fan was run on
  // the student's first sixteen plies only and thrown away after its weighing
  // was spliced on as text; `DELIB_PLY_CAP = 16` was a latency cap on teaching
  // (G4.5). The generation is cached once per lesson, so the engine time is
  // paid once. A ply the engine could not read answers null.
  const fanByPly: Array<readonly AnalysisLine[] | null> = [];
  for (let i = 0; i <= positions.length; i += 1) {
    const fen = i === 0 ? new Chess().fen() : positions[i - 1].fen;
    try {
      const analysis = await stockfishEngine.analyzeWithBudget(fen, 12, 1200);
      fanByPly.push(analysis?.topLines?.length ? analysis.topLines : null);
    } catch { fanByPly.push(null); }
  }
  // THE FOLLOW-UP PLAYED FIRST (`moveOrder`): the mover's next move in the
  // line, played instead of this one — one more read, made only when that move
  // is legal before this one (otherwise there is no order to swap).
  const followFirstByPly: Array<{ uci: string; line: AnalysisLine } | null> = [];
  for (let i = 0; i < positions.length; i += 1) {
    const follow = positions[i + 2]?.san;
    const fen = i === 0 ? new Chess().fen() : positions[i - 1].fen;
    let swapped: { uci: string; fen: string } | null = null;
    if (follow) {
      try { const c = new Chess(fen); const m = c.move(stripSanAnnotations(follow)); swapped = { uci: `${m.from}${m.to}${m.promotion ?? ''}`, fen: c.fen() }; } catch { swapped = null; }
    }
    if (!swapped) { followFirstByPly.push(null); continue; }
    try {
      const analysis = await stockfishEngine.analyzeWithBudget(swapped.fen, 12, 1200);
      followFirstByPly.push(analysis?.topLines?.[0] ? { uci: swapped.uci, line: analysis.topLines[0] } : null);
    } catch { followFirstByPly.push(null); }
  }
  // THE NULL-MOVE READ OF EVERY BOARD (WO-STORY-MATRIX-01 P1-9c): the side
  // to move passes — what the other side would do if left alone. One read a
  // board serves both moves around it: the board before a move is that move's
  // `passBefore`, the board after it its `passAfter`. What a move prepares or
  // stops is proven against it (`moveIntent`). A board in check has no pass.
  const passByPly: Array<readonly AnalysisLine[] | null> = [];
  for (let i = 0; i <= positions.length; i += 1) {
    const fen = i === 0 ? new Chess().fen() : positions[i - 1].fen;
    const pass = nullMoveFen(fen);
    if (!pass) { passByPly.push(null); continue; }
    try {
      const analysis = await stockfishEngine.analyzeWithBudget(pass, 12, 1200);
      passByPly.push(analysis?.topLines?.length ? analysis.topLines : null);
    } catch { passByPly.push(null); }
  }
  // EVERY LEGAL REPLY, ONE READ A BOARD (the reply tree, `ifTheyPlay`: his "if
  // Black plays Qe7, you play d4"): the board after each spine move, every
  // legal reply scored with its line, read at the student's rating — the
  // replies a player at their level plays are the human model's, not the
  // engine's top three (75% of the replies he names are outside them). The
  // same read the coach's own move is chosen from (`scoreEveryMove`).
  const treeRating = await getPlayerRating().catch(() => DEFAULT_STUDENT_RATING);
  const everyByPly: Array<readonly ReplyRead[] | null> = [];
  for (let i = 0; i < positions.length; i += 1) {
    try {
      const scored = await stockfishEngine.holdForQuestion((engine) => scoreEveryMove(engine, positions[i].fen, 1200));
      everyByPly.push(scored && scored.length ? scored : null);
    } catch { everyByPly.push(null); }
  }
  const readsAt = (i: number): IntentReads | null => {
    const before = fanByPly[i] ?? null;
    const after = fanByPly[i + 1] ?? null;
    const every = everyByPly[i] ?? null;
    return before || after
      ? { before: before ?? [], after: after ?? [], passBefore: passByPly[i] ?? [], passAfter: passByPly[i + 1] ?? [], followFirst: followFirstByPly[i] ?? null, ...(every ? { everyAfter: { replies: every, rating: treeRating } } : {}) }
      : null;
  };
  const costAt = (i: number): number | null => {
    const fen = i === 0 ? new Chess().fen() : positions[i - 1].fen;
    const uci = uciOfSan(fen, stripSanAnnotations(positions[i].san));
    return uci ? fanCostCp(fen, uci, fanByPly[i] ?? []) : null;
  };
  // THE REFUTED ALTERNATIVE (unified-coach N3, David 2026-09-15: "this is the
  // big one"): on the student's own opening plies, the move most people play
  // instead of the taught one, what it costs (engine, quiet-end graded), the
  // punishing line and the concept it lands — ONE composed fact, baked at
  // generation time. Gated by the student's NEED (N2): a ply they have mastered
  // is not re-taught; a cold student hears every one. NOT bounded by ply (B10,
  // 2026-09-22): `REFUTED_PLY_CAP = 12` was a latency cap on teaching — past
  // move 6 the student's own opening plies carried no refuted alternative
  // however much they needed one. The need gate is the only gate; a one-time
  // cached generation may spend the engine time.
  const refutedByPly: Record<number, RefutedAlternative> = {};
  const refutedFacts: NonNullable<WalkthroughTree['teaching']>['refuted'] = [];
  try {
    await ensureMastersDbLoaded().catch(() => undefined);
    const spineSans = positions.map((q) => q.san);
    // THE ONE ADAPTIVE ESTIMATE, never a literal (B10): `rating: 1500` here
    // handed the need loader — and so the departure-cost term — a number that
    // was nobody's. The ONE opening key (A1) scopes the departure + result terms.
    const rating = await getPlayerRating().catch(() => DEFAULT_STUDENT_RATING);
    const student = await loadStudentNeedContext({ rating, sans: spineSans, studentColor: studentSide, openingId: openingKeyFromSans(spineSans), eco: entry.eco ?? null })
      .catch(() => coldStudent(rating));
    const needPlies = new Set(teachingForLine(spineSans, studentSide, student)?.needPlies ?? []);
    for (let i = 0; i < positions.length; i += 1) {
      if (positions[i].movedBy !== studentSide) continue;
      if (!needPlies.has(i + 1)) continue;
      const preFen = i === 0 ? new Chess().fen() : positions[i - 1].fen;
      const candidates = candidatesForPosition(preFen, mastersMovesSync(preFen));
      if (candidates.length < 2) continue;
      try {
        const r = await refutedAlternative({ fenBefore: preFen, taughtSan: positions[i].san, candidates, studentColor: studentSide, depth: 12 });
        if (r) {
          refutedByPly[i] = r;
          refutedFacts.push({ ply: i + 1, alt: r.alt, pct: r.pct, costCp: r.costCp, concept: r.concept?.id ?? null });
        }
      } catch { /* the alternative is a bonus on this ply — never block generation */ }
    }
  } catch { /* never block generation */ }
  // THE COMPUTED BEATS (G0 — see `computedPlyBeat`). One per spine ply, from
  // the board, seat-stamped. Tour mode keeps every beat to its first sentence
  // (the student wants a quick playthrough, not a lecture).
  const startFenForBeats = new Chess().fen();
  // The opening plans the beats read (`storyPlanAfter` → `planFor`): loaded
  // before the first beat, so a move that prepares the masters' break says so.
  try { await loadOpeningIdentity(); } catch { /* the identity file is unreachable — the plan reads the live masters walk only */ }
  const spineVoice = newLessonVoice();
  // The capture RUN along the spine (…Nxb4 after cxb4 axb4 wins the pawn).
  const spineRuns = captureContextsAlong(startFenForBeats, positions.map((p) => p.san));
  const computedBeats: string[] = positions.map((p, i) => {
    const prev = spineRuns[i];
    const beat = computedPlyBeat(
      i === 0 ? startFenForBeats : positions[i - 1].fen, p.san, p.movedBy === studentSide, prev, spineVoice,
      positions.slice(i + 1, i + 1 + BRIEFING_LINE_PLIES).map((x) => x.san),
      i > 0 ? { fenBefore: i === 1 ? startFenForBeats : positions[i - 2].fen, san: positions[i - 1].san } : null,
      readsAt(i), costAt(i), refutedByPly[i] ?? null,
      positions.slice(0, i).map((x) => x.san),
    );
    return pace === 'tour' ? firstSentence(beat) : beat;
  });
  // The move the line is named for says the masters' break it prepares
  // through the composer itself (`preparesBreakClause` in moveThoughtFacts).
  const computedShorts: Array<string | undefined> = positions.map((p, i) =>
    computedPlyShort(i === 0 ? startFenForBeats : positions[i - 1].fen, p.fen, p.san, p.from, p.to),
  );

  // 3. Build the tree from the bottom up from the computed beats.
  //    Branches (if any) become the children of the spine's LAST
  //    node, so when the user reaches the end of the canonical line
  //    they see fork tiles for each named extension. Tapping a tile
  //    fires the deep-dive flow that resolves the canonical name and
  //    starts a fresh focused walkthrough.
  type ChildWrap = { node: WalkthroughTreeNode; label?: string; forkSubtitle?: string };
  // Branches sit at the spine terminus; replay each branch line from
  // there so its lead-the-eye arrows are code-computed too.
  const terminusFen = positions[positions.length - 1].fen;
  const spineSans = positions.map((q) => q.san);
  const branchChildren: ChildWrap[] = branches.map((b) => {
    // Notes ground this branch's arrows the same way they ground the spine's
    // (G0). Scoped per branch: a branch is a path the student takes INSTEAD of
    // the others, so one note may legitimately teach on two of them.
    const branchNoteIds = new Set<string>();
    // Resolved in FORWARD ply order and cached, because the tree below is
    // assembled bottom-up: walking the once-per-note dedupe in reverse would
    // hand a note to the deepest ply it touches instead of the first.
    // [0] = the branch move itself, [1 + j] = extension move j.
    const branchNoteSources: Array<string | null> = [];
    // CODE-COMPUTED arrows for [b.san, ...extensionMoves], replayed
    // from the spine terminus. branchSeq[0] = b.san's replayed move;
    // branchSeq[1 + j] = extensionMoves[j]'s.
    const branchSeq: LineMove[] = [];
    const bc = new Chess(terminusFen);
    for (const san of [b.san, ...b.extensionMoves]) {
      try {
        const m = bc.move(stripSanAnnotations(san));
        branchSeq.push({ from: m.from, to: m.to, color: m.color, fen: bc.fen() });
      } catch {
        break; // shouldn't happen (DB-validated), but never throw mid-build
      }
    }
    const branchSans = [b.san, ...b.extensionMoves];
    for (let k = 0; k < branchSeq.length; k += 1) {
      branchNoteSources.push(
        corpusNotes
          ? noteArrowSourceAt(
            [...spineSans, ...branchSans.slice(0, k + 1)],
            branchSeq[k].fen,
            branchNoteIds,
            entry.canonicalName,
            studentSide,
          )
          : null,
      );
    }
    // The branch's first move belongs to the side whose turn it is
    // after the canonical's last ply. Position[i].ply = i, so after
    // the last spine move the next ply is positions.length (odd =
    // Black moved last → White to move; even = White moved last →
    // Black to move).
    const branchMovedBy: 'white' | 'black' =
      positions.length % 2 === 0 ? 'white' : 'black';
    // The spoken teaser NAMES the variation (the map the student is
    // learning) and then says what its first move does — computed from the
    // terminus board, never authored.
    const terminusPrev = spineRuns[positions.length];
    const branchRuns = captureContextsAlong(terminusFen, branchSans, terminusPrev);
    // Each branch continues the spine's lesson: it remembers what the spine
    // already taught, and its own extension beats are said in play order.
    const branchVoice = forkLessonVoice(spineVoice);
    const spineLen = positions.length;
    const spineLast = spineLen > 0 ? { fenBefore: spineLen === 1 ? startFenForBeats : positions[spineLen - 2].fen, san: positions[spineLen - 1].san } : null;
    const branchBeat = branchSeq[0]
      // A branch tile is read from the board alone: the engine pass reads the spine.
      ? computedPlyBeat(terminusFen, b.san, branchMovedBy === studentSide, terminusPrev, branchVoice, branchSans.slice(1, 1 + BRIEFING_LINE_PLIES), spineLast, null, null, null, positions.map((x) => x.san))
      : '';
    const extBeats = b.extensionMoves.map((extSan, j) => {
      const extMovedBy: 'white' | 'black' = (positions.length + 1 + j) % 2 === 0 ? 'white' : 'black';
      return branchSeq[j] && branchSeq[j + 1]
        ? computedPlyBeat(
          branchSeq[j].fen, extSan, extMovedBy === studentSide, branchRuns[j + 1], branchVoice,
          branchSans.slice(j + 2, j + 2 + BRIEFING_LINE_PLIES),
          { fenBefore: j === 0 ? terminusFen : branchSeq[j - 1].fen, san: branchSans[j] },
          null, null, null,
          [...positions.map((x) => x.san), ...branchSans.slice(0, j + 1)],
        )
        : '';
    });
    // A tile from the GAMES DATABASE leads with how often it is played (its
    // label is a bare move, nothing to name); a curated tile names its variation.
    const lead = b.teaserLead ?? `${b.label}.`;
    const teaser = branchBeat
      ? `${lead} ${branchBeat}`
      : b.teaserLead ?? `${b.label} — ${b.count} sub-line${b.count === 1 ? '' : 's'} in the database.`;
    const tileSubtitle = b.subtitle ?? `${b.label} — ${b.count} sub-line${b.count === 1 ? '' : 's'}`;
    // Walk extension moves bottom-up to build the branch's chain.
    // Each extension ply gets its own node. User: "ALL lines extend
    // to here [middlegame]." Without these extensions every branch
    // dropped off at the moment the variation gets named — no plan,
    // no middlegame transition.
    let extChildren: ChildWrap[] = [];
    for (let j = b.extensionMoves.length - 1; j >= 0; j -= 1) {
      const extSan = b.extensionMoves[j];
      // The branch's first move (b.san) sits at spine ply
      // positions.length (the next ply after the canonical line). The
      // j-th extension move therefore sits at the 0-indexed spine ply
      // positions.length + 1 + j, so its side follows the SAME parity
      // rule the spine uses (positions[i].movedBy = i % 2 === 0 ?
      // 'white' : 'black'). Getting this right keeps node.movedBy — and
      // the "White/Black castles" wording — correct on extension nodes.
      const absolutePly = positions.length + 1 + j;
      const extMovedBy: 'white' | 'black' =
        absolutePly % 2 === 0 ? 'white' : 'black';
      // branchSeq[j] is the move BEFORE extension j (branchSeq[0] = b.san),
      // so its fen is this extension's fenBefore.
      const extBefore = branchSeq[j];
      const extAfter = branchSeq[j + 1];
      const extGenerated = extBefore && extAfter ? extBeats[j] : '';
      // Same note-leads rule as the spine. The branch's arrows were ALREADY
      // grounded on this note (`branchNoteSources` below); until now the prose
      // never said what they pointed at, so a green arrow could land on a
      // square the narration never named — the lead-the-eye defect.
      const extNote = branchNoteSources[j + 1] ?? null;
      const said = extNote
        ? (extGenerated ? `${extNote} ${extGenerated}` : extNote)
        : extGenerated;
      // Where the games run out, the last move says so — the fact, not a plan.
      const text = j === b.extensionMoves.length - 1 && b.endNote ? `${said} ${b.endNote}`.trim() : said;
      const shortText = extBefore && extAfter
        ? computedPlyShort(extBefore.fen, extAfter.fen, extSan, extAfter.from, extAfter.to)
        : undefined;
      const node: WalkthroughTreeNode = {
        san: extSan,
        movedBy: extMovedBy,
        idea: text,
        children: extChildren,
      };
      if (shortText) node.shortIdea = shortText;
      // Opening-tab grammar (see the spine build below): orange trail on
      // the played move + green mention arrows. branchSeq[1 + j] is the
      // j-th extension move's replayed from/to/fen.
      const extMove = branchSeq[j + 1];
      if (extMove) {
        node.narration = beatSegments(branchNoteSources[j + 1] ?? null, text, extMove, branchSeq[j].fen, studentSide, shortText);
      }
      extChildren = [{ node }];
    }
    const shortTeaser = branchSeq[0]
      ? computedPlyShort(terminusFen, branchSeq[0].fen, b.san, branchSeq[0].from, branchSeq[0].to)
      : undefined;
    // The note leads what is SPOKEN on the branch move. `teaser` itself stays
    // untouched — it doubles as the fork tile's `forkSubtitle`, which must
    // remain a short label, not a paragraph.
    const branchNote = branchNoteSources[0] ?? null;
    const branchSaid = branchNote ? `${branchNote} ${teaser}` : teaser;
    const branchSpoken = b.extensionMoves.length === 0 && b.endNote ? `${branchSaid} ${b.endNote}` : branchSaid;
    const branchNode: WalkthroughTreeNode = {
      san: b.san,
      movedBy: branchMovedBy,
      idea: branchSpoken,
      children: extChildren,
    };
    if (shortTeaser) branchNode.shortIdea = shortTeaser;
    const branchMove = branchSeq[0];
    if (branchMove) {
      branchNode.narration = beatSegments(branchNoteSources[0] ?? null, branchSpoken, branchMove, terminusFen, studentSide, shortTeaser);
    }
    return {
      label: b.label,
      forkSubtitle: tileSubtitle,
      node: branchNode,
    };
  });
  let nextChildren: ChildWrap[] = branchChildren;
  // DETERMINISTIC teaching splice (David 2026-07-30: the corpus must reach the
  // "teach me X" walkthrough as PACKAGE, not as advisory prompt context the
  // model may ignore). CODE walks each spine ply, looks up the corpus note
  // taught EXACTLY at that position (move-prefix or transposition-safe FEN —
  // never the fuzzy tiers, so a note can't land on the wrong ply), grades its
  // prose against that ply's board, and appends it to the spoken idea. The
  // LLM's generated prose stays; the teaching rides regardless of what the
  // model did with the advisory block. Once per note id, so an opening-level
  // note can't spam every ply.
  const splicedNoteIds = new Set<string>();
  // One introduction per variation per lesson — see `authoredNoteAt`.
  const authoredNamesUsed = new Set<string>();
  // Which plies the AUTHORED tier spoke on, and in what words — kept apart
  // from `plyNoteText` because that array also holds corpus-note text, so
  // reading authored coverage off it would over-report every corpus hit as a
  // hand-written one.
  const authoredSpoke: Array<{ ply: number; variation: string; text: string }> = [];
  // Selected for the right ply and then refused by the board-truth gate. Kept
  // apart from silence: they are different failures with different fixes.
  const authoredRefused: Array<{ ply: number; variation: string; text: string }> = [];
  // The repertoire entry that actually HOLDS the authored prose. The generator's
  // own `entry` is a DB record with no variations — passing it was how the first
  // cut of this tier shipped dead. Resolved once per lesson, not per ply.
  // The SPINE is passed, and it is what actually decides. Name matching is a
  // translation layer between two independent human conventions and it leaked
  // twice in one day — first on British spelling, then on the repertoire's
  // family shorthand ("Sicilian: Najdorf") and its own sub-opening entries
  // ("Evans Gambit", filed under "Italian Game" in the database). Names resolved
  // 31 of 43 openings; the moves resolve all 43, because a line that walks this
  // entry IS this entry regardless of what either source calls it.
  const authoredEntry = authoredEntryFor(
    entry.canonicalName,
    authoredRepertoire as unknown as Parameters<typeof authoredEntryFor>[1],
    positions.map((p) => p.san).filter((san): san is string => typeof san === 'string'),
  );
  // The GROUNDED arrow source per spine ply — the note's graded teaching text,
  // captured BEFORE the house-voice reword so the arrows can never drift with
  // the model's phrasing (G0, see `noteArrowSourceAt`). null = ungrounded ply.
  const plyNoteText: Array<string | null> = positions.map(() => null);
  // PASS 1 — assemble each ply's raw material.
  //
  // THE NOTE LEADS (David 2026-08-04: "corpus notes are primary for teach me x
  // opening"). The corpus note is the TEACHING; the generated prose is what
  // fills in around it. Until now the order was the other way round — the
  // model's idea led and the note was appended — which read as an afterthought
  // and left the spoken beat opening on prose the arrows were not grounded in
  // (the arrows already come from the note, see `noteArrowSourceAt`). Leading
  // with the note puts voice and board on the same source, which is the G0
  // posture: the note is the fact, the model only phrases it.
  //
  // Nothing real is discarded — the COMPUTED beat still follows the note.
  // What used to sit here was the model's authored idea (G0 inversion,
  // WO-STANDARD-01 F1 — see `computedPlyBeat`), and before that a SAN-shaped
  // template ("Nc3 — developing toward the center and eyeing key squares")
  // that named nothing about the position in front of the student. A ply the
  // computer has nothing to say about is silent, which the narration rules
  // explicitly allow.
  const rawPlyTexts: string[] = positions.map((p, i) => {
    const generated = computedBeats[i] ?? '';
    // NO CANNED LINE WHEN NOTHING REAL IS AVAILABLE (David 2026-08-12: "adds
    // no value. It can be removed"). This used to emit a template chosen by SAN
    // shape — "Nc3 — developing toward the center and eyeing key squares" —
    // which names nothing about THIS position and is filler by the project's
    // own rule: a spoken sentence must name a square, a piece, or a concept the
    // student can look at. Silence is explicitly allowed; an empty idea is no
    // narration, and the board is the lesson on those plies.
    const fallback = generated;
    try {
      const prefix = positions.slice(0, i + 1).map((q) => q.san);
      // THE COMPUTED CONCEPT (David 2026-09-14: "coach can speak these themes
      // and concepts during game play as well as puzzles"). When the taught
      // move LANDS a tactic — the trap branches, the punish plies — the ply's
      // beat two is the tactic named plus its invariant, computed by the same
      // engine the live briefing / Learn / review speak (one computational
      // system). It outranks the generated aside and the weighing as beat two:
      // the pattern that just landed IS the lesson on that ply. The two-beat
      // contract holds — it replaces beat two, never adds a third.
      const preFen = i === 0 ? new Chess().fen() : positions[i - 1].fen;
      const landed = landedTacticTeaching(preFen, p.san);
      const teaching = corpusNotes ? noteArrowSourceAt(prefix, p.fen, splicedNoteIds, entry.canonicalName, studentSide) : null;
      const refuted = refutedByPly[i]?.text;
      if (teaching) {
        plyNoteText[i] = teaching;
        if (landed) return `${teaching} ${landed.text}`;
        // THE REFUTED ALTERNATIVE is beat two when the note holds beat one — it
        // is the theory content itself, so it outranks the generated aside.
        if (refuted) return `${teaching} ${refuted}`;
        // TWO BEATS PER MOVE, NOT THREE (David 2026-09-12: "Two beats if both
        // teachings are legit").
        //
        // The corpus note is beat one — it is the teaching, and it keeps its
        // sentences. The generated prose is beat two: a supporting aside, so it
        // gets ONE sentence. It used to be appended whole, and since narration
        // is spoken one sentence at a time, a two-sentence addition made three
        // utterances for a single move. Walking the Accelerated Dragon, the
        // knight-to-f3 ply spoke three times: the note, then "with precise play
        // White is slightly better, but it's a very playable position that's
        // easy to learn" (which names no square — filler by the project's own
        // rule), then a third line about a different move order.
        return generated ? `${teaching} ${firstSentence(generated)}` : teaching;
      }
      // TIER 3 — THE HAND-WRITTEN PROSE, BEFORE ANYTHING COMPUTED.
      //
      // David 2026-08-12: "I still want the computer narrations to fire after
      // the handwritten narrations." All 318 variations in repertoire.json
      // carry an authored `explanation` and none of it reached the voice —
      // the splice went straight from corpus note to model output, so on every
      // ply the corpus could not reach (about six in seven) the model wrote
      // from scratch over the top of text that was already written.
      //
      // Graded like every other tier. Being hand-written earns it no exemption:
      // it speaks only at the ply its own variation begins (see
      // `authoredNoteAt`), and only if it is true of that board.
      const authored = authoredEntry ? authoredNoteAt(authoredEntry, prefix, authoredNamesUsed) : null;
      if (authored) {
        const graded = gradeNarrationText(authored.text, p.fen, 'openingGenerator.authoredNote');
        if (graded?.trim()) {
          plyNoteText[i] = graded;
          authoredSpoke.push({ ply: i, variation: authored.variationName, text: graded });
          if (landed) return `${graded} ${landed.text}`;
          if (refuted) return `${graded} ${refuted}`;
          return generated ? `${graded} ${generated}` : graded;
        }
        // SELECTED, THEN REFUSED BY THE GATE. A different outcome from never
        // being selected, and the two were reported as one — which sent three
        // prod runs chasing a selection bug that offline could not reproduce,
        // because offline the selection was fine and the grading was the step
        // that dropped it.
        authoredRefused.push({ ply: i, variation: authored.variationName, text: authored.text.slice(0, 160) });
      }
      // TIER 3 — no note, no authored prose. Splice the computed weighing (the
      // tempting alternatives) when we have it for this student ply. Even a
      // silent generated idea now speaks the discussion; the taught move stays
      // the conclusion (the weighing carries no "the move is X").
      // THE MOVE'S THOUGHT SPEAKS WHOLE (WO-ONE-COACH-01): the one composer
      // already chose what the move says — its lead and a second job only when
      // it weighs as much — so it is never cut back to its first sentence. The
      // tactic it lands, or the move most people play instead, or the weighing,
      // follows it: what the move did, then the choices, in his order.
      if (landed) return fallback ? `${fallback} ${landed.text}` : landed.text;
      // The move most players choose here and the engine's own rule-outs are
      // facts in the beat's choices step: the composer says them, not a splice.
      return fallback;
    } catch {
      /* the corpus is a bonus, never a blocker */
      return fallback;
    }
  });

  // A TIER NOBODY CAN SEE FIRE IS A TIER NOBODY CAN TELL IS DEAD. This one
  // already shipped dead once — wired to an object with no `variations`, with
  // green unit tests over it the whole time — and a prod audit could not tell
  // the difference either, because PASS 2 rewords the authored sentence into
  // the house voice and no literal phrase survives to match on. So say it out
  // loud: which variation spoke, at which ply, in its pre-reword words.
  if (authoredSpoke.length > 0) {
    void logAppAudit({
      kind: 'coach-surface-migrated',
      category: 'subsystem',
      source: 'openingGenerator.authoredTier',
      summary: `authored prose spoke on ${authoredSpoke.length} ply(s) of "${entry.canonicalName}": ${authoredSpoke.map((a) => a.variation).join(' | ')}`,
      details: JSON.stringify({
        plies: authoredSpoke.map((a) => a.ply),
        variations: authoredSpoke.map((a) => a.variation),
        firstText: authoredSpoke[0].text.slice(0, 240),
      }),
    });
  } else {
    // SAY WHY IT DIDN'T SPEAK. Three prod runs went silent on the French and
    // each time the cause had to be guessed at from the outside — a stale
    // cache, then a name that would not resolve, then a bake that turned out
    // not to exist — while offline the same data fired correctly every time.
    // Three guesses is two too many. The failure has exactly three possible
    // causes and the generator knows which one it hit, so it reports it.
    const why = !authoredEntry
      ? `resolved to NO repertoire entry`
      : authoredRefused.length > 0
        ? `selected ${authoredRefused.length} variation(s) and the board-truth gate refused every one`
        : `resolved to "${authoredEntry.name ?? '(unnamed)'}" but no variation began on this spine`;
    void logAppAudit({
      kind: 'coach-surface-migrated',
      category: 'subsystem',
      source: 'openingGenerator.authoredTier.silent',
      summary: `authored tier silent: "${entry.canonicalName}" — ${why}`,
      details: JSON.stringify({
        canonicalName: entry.canonicalName,
        resolved: authoredEntry?.name ?? null,
        variationsAvailable: (authoredEntry?.variations ?? []).length,
        refused: authoredRefused,
        spine: positions.slice(0, 12).map((p) => p.san),
      }),
    });
  }

  // PASS 2 — THE ONE CHOKEPOINT (G0). Every beat assembled above is already
  // tight prose from a computer or a hand-written note: the corpus note (graded
  // at selection), the authored variation prose (graded), the landed tactic,
  // the refuted alternative, the weighing, the computed briefing. So the beat
  // goes through `voiceFacts` with `preferRaw` — spoken as computed, no model
  // in the loop, identical with the provider dead — which is the purest G0
  // and what David asked for on this surface ("I want to hear only the
  // computer", 2026-09-17). `speakableFacts` still strips any internal label
  // or arrow notation on the way out.
  //
  // This REPLACES the house-voice reword (2026-07-30 → 2026-09-22): a second
  // structured call that asked the model to "reword only", re-graded every
  // line against its board and reverted any line that dropped an arrow move.
  // Those three nets existed because the model was allowed to touch the
  // prose; with the beat spoken as computed, the arrows the note names are
  // in the sentence by construction. A warm `walkthrough-beat` register is
  // the follow-up if the fusion of note + computed beat into one voice is
  // wanted back — it would be one register added to voiceFacts, not a second
  // call in here.
  const finalPlyTexts: string[] = await Promise.all(rawPlyTexts.map(async (raw) => {
    if (!raw.trim()) return raw;
    try {
      return (await voiceFacts(raw, {
        preferRaw: true,
        intent: 'walkthrough-beat',
        perspective: { mode: 'student', studentSide },
      })) ?? raw;
    } catch {
      return raw;
    }
  }));

  for (let i = positions.length - 1; i >= 0; i -= 1) {
    const p = positions[i];
    const text = finalPlyTexts[i] ?? rawPlyTexts[i];
    const shortText = computedShorts[i];
    const node: WalkthroughTreeNode = {
      san: p.san,
      movedBy: p.movedBy,
      idea: text,
      children: nextChildren,
    };
    if (shortText) node.shortIdea = shortText;
    // THE OPENING-TAB ARROW GRAMMAR (David 2026-07-31, third request —
    // "the arrows on the coach tab need to MATCH the opening tab"):
    // ORANGE trail on the played move (LessonPlayer's TRAIL), GREEN vision
    // arrows ONLY for moves the narration actually NAMES (deriveNarrationArrows
    // — the same helper the opening tab uses), YELLOW highlights on squares
    // the narration points at. The old threat/look-ahead heuristics
    // (computeLeadEyeArrows) are GONE from walkthrough segments — they drew
    // arrows at squares the voice never talked about, which is exactly the
    // "wrong arrows" David kept reporting.
    //
    // G0 (David 2026-08-01): the arrows come from the NOTE, not the model's
    // prose. Scraping the finished narration handed the model the board — what
    // it chose to mention became what the student's eye was led to. The note is
    // what the narration is grounded in, so `plyNoteText[i]` (graded against
    // this ply's board, captured before the reword) is the arrow source
    // whenever the ply is grounded. An UNGROUNDED ply has no note to read, so
    // it falls back to the prose exactly as before — deterministic either way.
    // A BAKED ply carries no plyNoteText and correctly falls back to its prose:
    // that prose IS the teaching, reworded and board-gated OFFLINE where a bad
    // line could be rejected. Deriving from it is still deriving from grounded
    // content — it is not the runtime model choosing what to point at.
    // Highlights read the SAME source as the arrows (the note when the ply is
    // grounded), plus every square the SPOKEN beat names (marks sweep
    // 2026-11-08), and the beat is split by sentence so the board reveals in
    // step with the voice — one builder for the spine and the branches.
    const prevFen = i > 0 ? positions[i - 1].fen : new Chess().fen();
    const segs = beatSegments(plyNoteText[i], text, p, prevFen, studentSide, shortText);
    if (node.ideaFlipped) segs[0].textFlipped = node.ideaFlipped;
    if (node.shortIdeaFlipped) segs[0].shortTextFlipped = node.shortIdeaFlipped;
    node.narration = segs;
    nextChildren = [{ node }];
  }
  // In Face mode, surface the canonical counter's name with a
  // "Facing: <original>" prefix so the UI shows what the student is
  // learning to play AGAINST. Cache key prefixing handled by the
  // caller in CoachTeachPage (existing Face: prefix logic).
  const displayName = faceContext
    ? `${entry.canonicalName} (facing ${faceContext.originalDisplayName})`
    : entry.canonicalName;
  // THE ONE SELECTOR reads the taught line once (unified-coach N1): the thesis
  // (the landed tactic the line turns on, else the structure→plan), the moment
  // plies and the thread ride the tree as FACTS; the surface renders them in
  // its register. Never a blocker — a tree without `teaching` is the pre-N1 tree.
  //
  // THE INTRO IS THE THESIS (G0). The model used to write "the HOOK — the ONE
  // question this opening turns on"; that question is exactly what the
  // selector computes, rendered in the present register.
  let teaching: WalkthroughTree['teaching'];
  let thesisLine = '';
  try {
    const startFen = new Chess().fen();
    const selectorPlies: SelectorPly[] = positions.map((q, i) => ({
      ply: i + 1, san: q.san, fenBefore: i === 0 ? startFen : positions[i - 1].fen, fenAfter: q.fen,
      playerColor: (i % 2 === 0 ? 'white' : 'black'),
    }));
    const pkg = selectTeaching({ plies: selectorPlies, studentColor: studentSide, kind: 'line', surface: 'teach' });
    teaching = { ...summarizeTeaching(pkg), refuted: refutedFacts };
    thesisLine = renderThesis(pkg.thesis, registerFor('teach')).trim();
    void logAppAudit({
      kind: 'coach-surface-migrated',
      category: 'subsystem',
      source: 'openingGenerator.teachingSelector',
      summary: `selector read "${entry.canonicalName}": thesis=${pkg.thesis.kind}${pkg.thesis.tactic ? `/${pkg.thesis.tactic}` : ''}@${pkg.thesis.ply ?? '-'} moments=[${pkg.moments.map((m) => m.ply).join(',')}] thread=[${[...pkg.onThread].join(',')}]`,
    });
  } catch { teaching = undefined; }
  // WHAT THE OPENING IS (the identity computer) — what it provokes, the
  // structure its master main line reaches, a lasting gambit, sharpness, OTB
  // master games — from the student's seat, after the thesis.
  let identityLine = '';
  try {
    await loadOpeningIdentity();
    identityLine = openingIdentityLine(entry.canonicalName, studentSide === 'black' ? 'b' : 'w', 'seat', null, true)?.text ?? '';
  } catch { identityLine = ''; }
  const tree: WalkthroughTree = {
    ...(teaching ? { teaching } : {}),
    openingName: displayName,
    eco: entry.eco,
    studentSide,
    intro: [thesisLine ? `${displayName}. ${thesisLine}` : `${displayName} — let's walk through the main line.`, identityLine, explorerResults,
      // Said, never hidden: a lesson the games database could not be reached
      // for is the short version, and the next ask rebuilds it (never cached).
      explorerIncomplete && !explorerBuilt ? "The master games couldn't be reached just now, so this is the short version — ask again in a minute and it goes deeper." : null,
    ].filter(Boolean).join(' '),
    outro: await lessonPlanOutro(spineMoves.map(stripSanAnnotations), studentSide, entry.canonicalName),
    root: { san: null, movedBy: null, idea: '', children: nextChildren },
    ...(explorerIncomplete ? { explorerIncomplete: true } : {}),
  };
  // Drop redundant arrows (no-ops + arrows pointing AT the move's
  // own destination). Production audit (build 088b57a): user reported
  // "the first pawn push has a forward and diagonal arrow." 1.e4
  // shouldn't draw e2→e4 (the board animates that) — only threats
  // / look-aheads. The legacy free-form gen path runs this repair;
  // the DB-narration path (this function) was missing it, so the
  // LLM's redundant arrows survived to the board.
  const droppedArrows = repairNarrationArrows(tree);
  if (droppedArrows > 0) {
    void logAppAudit({
      kind: 'coach-surface-migrated',
      category: 'subsystem',
      source: 'openingGenerator.generateOpeningFromDbNarration',
      summary: `dropped ${droppedArrows} redundant narration arrows for "${name}"`,
    });
  }
  return tree;
}

/** DB-only fallback walkthrough builder. When both LLM gen attempts
 *  fail (parse errors, validation failures, etc.), we DON'T fail the
 *  user-facing experience. We synthesize a minimal linear walkthrough
 *  from the Lichess DB's canonical PGN with template-based narration.
 *  The user still gets a lesson — basic, but functional — and they
 *  can /clearcache later to retry the LLM gen.
 *
 *  The fallback tree is marked with fallbackOnly=true (extension on
 *  WalkthroughTree's optional metadata) so the UI can surface a
 *  "regenerate full lesson" prompt later. Cache stores it like a
 *  normal tree so subsequent loads are instant. */
function buildFallbackTreeFromDb(
  name: string,
  entryOverride?: TeachEntryOverride,
): WalkthroughTree | null {
  const entry = entryOverride ?? resolveCuratedVariation(name) ?? resolveOpeningEntry(name);
  if (!entry || entry.moves.length === 0) return null;
  // Replay the PGN to validate moves before building. If the DB
  // entry's PGN is malformed (extremely rare — the DB is curated),
  // bail out and let the caller fall through.
  const c = new Chess();
  const fensBefore: string[] = [];
  for (const san of entry.moves) {
    fensBefore.push(c.fen());
    try {
      c.move(stripSanAnnotations(san));
    } catch {
      return null;
    }
  }
  const studentSide = entryOverride ? entryOverride.studentSide : inferStudentSideFromName(entry.canonicalName);
  // Build a chain of nodes from leaf back to root. THE COMPUTED TEACH FLOOR
  // (David 2026-09-07, fork A): even when the LLM gen failed and we fall back to
  // the DB line, each node states the move's ranked ramifications in the
  // present-tense teach register (buildReviewMoveBriefing) instead of an empty
  // idea — board-true, no LLM. So teach never drops to thin generic.
  type ChildWrap = { node: WalkthroughTreeNode };
  let nextChildren: ChildWrap[] = [];
  // Said in PLAY order through the DNA door (the build below is bottom-up,
  // and say-once must run forward or the last ply is the one taught in full).
  const dbVoice = newLessonVoice();
  const dbRuns = captureContextsAlong(fensBefore[0], entry.moves.map(stripSanAnnotations));
  const dbIdeas = entry.moves.map((san, i) => lessonThought({ ...thoughtSettings(writerFor('lesson')),
    fenBefore: fensBefore[i],
    san: stripSanAnnotations(san),
    prev: dbRuns[i],
    moverIsStudent: (i % 2 === 0 ? 'white' : 'black') === studentSide,
    line: entry.moves.slice(i + 1, i + 1 + BRIEFING_LINE_PLIES).map(stripSanAnnotations),
    theirLast: i > 0 ? { fenBefore: fensBefore[i - 1], san: stripSanAnnotations(entry.moves[i - 1]) } : null,
    history: entry.moves.slice(0, i).map(stripSanAnnotations),
    // The DB-only fallback is built without the engine: no read here.
    reads: null, costCp: null,
  }, dbVoice, null));
  for (let i = entry.moves.length - 1; i >= 0; i -= 1) {
    const san = entry.moves[i];
    const movedBy: 'white' | 'black' = i % 2 === 0 ? 'white' : 'black';
    const idea = dbIdeas[i];
    const node: WalkthroughTreeNode = {
      san,
      movedBy,
      idea,
      children: nextChildren,
    };
    nextChildren = [{ node }];
  }
  const fallbackTeaching = teachingForLine(entry.moves.map(stripSanAnnotations), studentSide);
  const tree: WalkthroughTree = {
    ...(fallbackTeaching ? { teaching: fallbackTeaching } : {}),
    openingName: entry.canonicalName,
    eco: entry.eco,
    studentSide,
    intro: `${entry.canonicalName} — book moves from the Lichess opening database. This is a quick walkthrough of the canonical line; full coach commentary will load on the next session.`,
    outro: `That's the canonical book line for the ${entry.canonicalName}. Drill the moves to lock them in, or ask for a deeper variation.`,
    root: {
      san: null,
      movedBy: null,
      idea: '',
      children: nextChildren,
    },
  };
  return tree;
}

/** Same logic as inferStudentSide in src/data/openingWalkthroughs/index.ts
 *  but local so this module doesn't import from a sibling. */

/** Strip a leading move-recitation sentence from an intro string.
 *
 *  Production audit (build 6393c0f): user reported the intro for
 *  Italian Game opened with "After 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 —
 *  symmetrical opening" before saying anything useful. The student
 *  is about to SEE those moves animate; reading them aloud first
 *  is filler. Their words: "the narration said the 4 fen lines in
 *  a row and then said symmetrical opening. That's what I wanted
 *  fixed."
 *
 *  Heuristic: if the FIRST sentence mentions a move-number pattern
 *  (e.g. "1.e4", "2...Nc6", "After 1.d4..."), drop it and keep
 *  whatever comes after. If the entire intro is move recitation
 *  with nothing after, returns "" so the caller can fall back to
 *  the generic frame.
 *
 *  Exported for testing. */
export function stripMoveRecitationLeadIn(intro: string): string {
  const trimmed = intro.trim();
  if (!trimmed) return '';
  // Match the opening lead-in patterns that recite moves:
  //   "After 1.e4 e5 2.Nf3..."
  //   "Following 1.d4 d5 c4..."
  //   "Starting from 1.e4 c5..."
  //   "1.e4 e5 2.Nf3 — ..."  (move list at the very start)
  // Detect a move-number token like "1.e4", "12.Nf3", "1...e5".
  const MOVE_TOKEN_RE = /\b\d{1,2}(?:\.{1,3})\s*[A-Za-z][a-h0-9OxNBRQK+#=…-]*/;
  // Split into sentences on punctuation. Em-dashes count as breaks
  // because the LLM often writes "After 1.e4 e5 2.Nf3 — symmetrical
  // opening" where the dash is the structural break.
  const sentences = trimmed
    .split(/(?<=[.!?])\s+|\s+—\s+|\s+–\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  // Strip any leading sentence that contains a move-number token.
  while (sentences.length > 0 && MOVE_TOKEN_RE.test(sentences[0])) {
    sentences.shift();
  }
  return sentences.join(' ').trim();
}

/** Build a linear walkthrough tree from a curated trap PGN (no LLM
 *  call — the curator's explanation IS the intro, per-move text is
 *  the terse SAN announcement). Used when a student taps a trap
 *  tile in the line picker. The tree is single-spine (no forks),
 *  ending at the punishment position. */
export function buildTrapWalkthroughTreeFromPgn(opts: {
  trapName: string;
  parentOpeningName: string;
  eco: string;
  pgn: string;
  explanation: string;
}): WalkthroughTree | null {
  const moves = opts.pgn.trim().split(/\s+/).filter(Boolean);
  if (moves.length === 0) return null;
  const c = new Chess();
  type Pos = { san: string; movedBy: 'white' | 'black'; ply: number };
  const positions: Pos[] = [];
  for (let i = 0; i < moves.length; i += 1) {
    try {
      c.move(stripSanAnnotations(moves[i]));
    } catch {
      return null;
    }
    positions.push({
      san: moves[i],
      movedBy: i % 2 === 0 ? 'white' : 'black',
      ply: i,
    });
  }
  // Build bottom-up: leaf has no children, each move wraps the next.
  type ChildWrap = { node: WalkthroughTreeNode };
  let nextChildren: ChildWrap[] = [];
  for (let i = positions.length - 1; i >= 0; i -= 1) {
    const p = positions[i];
    const node: WalkthroughTreeNode = {
      san: p.san,
      movedBy: p.movedBy,
      idea: '',
      children: nextChildren,
    };
    nextChildren = [{ node }];
  }
  // The trap's "studentSide" is the side that PUNISHES the trap —
  // the side whose final move wins material. PGN ends with the
  // punisher's strike, so studentSide = whoever moved last.
  const lastMover = positions[positions.length - 1].movedBy;
  return {
    openingName: `Trap: ${opts.trapName}`,
    eco: opts.eco,
    studentSide: lastMover,
    intro: `${opts.trapName} — from ${opts.parentOpeningName}. ${opts.explanation}`,
    outro: `That's the trap. Watch for this pattern in your games.`,
    root: { san: null, movedBy: null, idea: '', children: nextChildren },
  };
}

export async function generateOpening(
  name: string,
  options?: GenerateOpeningOptions,
): Promise<GenerationResult> {
  const mode = options?.mode ?? 'learn';
  const pace = options?.pace ?? 'full';
  void logAppAudit({
    kind: 'coach-surface-migrated',
    category: 'subsystem',
    source: 'openingGenerator.generateOpening',
    summary: `generation requested for "${name}" (mode=${mode}, pace=${pace})`,
  });

  // PRIMARY PATH: trust the Lichess DB as the source of truth. Code
  // builds the tree skeleton (legal moves from DB, FENs from chess.js
  // replay); the LLM only writes per-move narration text. User's
  // word: "Have the LLM trust the structure. It is the source of
  // truth. Sounds like the LLM is trying to verify the structure
  // before running narration. It shouldn't have to do that if the
  // brain is pulling straight from the DB."
  //
  // FACE mode — the student is learning the counter to the named
  // opening, not the opening itself. We resolve the canonical
  // counter from the Lichess DB (the most-popular sibling
  // extension is by definition the main-line counter — for Sicilian
  // Dragon it's the Yugoslav Attack at Be3, for Najdorf it's the
  // Bg5 Main Line, etc) and run THAT through the same DB-narration
  // pipeline as learn mode. studentSide gets flipped automatically
  // (see faceContext handling inside generateOpeningFromDbNarration).
  // User: "I want that narration fix built!" — applies the same
  // architectural inversion that fixed learn mode.
  if (mode === 'face') {
    try {
      const original = resolveOpeningEntry(name);
      if (original) {
        const shortPgn =
          findShortestCanonicalPgn(original.canonicalName) ??
          original.moves.join(' ');
        const counters = findSiblingExtensionBranches(
          original.canonicalName,
          shortPgn,
        );
        if (counters.length > 0) {
          // counters[] is sorted by popularity descending; the first
          // is the main-line counter.
          const counter = counters[0];
          const fromDb = await generateOpeningFromDbNarration(
            counter.fullName,
            pace,
            { originalDisplayName: original.canonicalName },
          );
          if (fromDb) {
            void logAppAudit({
              kind: 'coach-surface-migrated',
              category: 'subsystem',
              source: 'openingGenerator.generateOpening',
              summary: `face mode resolved "${name}" → counter "${counter.fullName}" via DB-narration`,
            });
            return { ok: true, tree: fromDb };
          }
        } else {
          void logAppAudit({
            kind: 'coach-surface-migrated',
            category: 'subsystem',
            source: 'openingGenerator.generateOpening',
            summary: `face mode found no DB counter for "${name}" — falling back to legacy free-form gen`,
          });
        }
      }
    } catch (err) {
      void logAppAudit({
        kind: 'llm-error',
        category: 'subsystem',
        source: 'openingGenerator.generateOpening',
        summary: `face DB-narration path threw for "${name}" — falling back: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
  if (mode === 'learn') {
    try {
      const fromDb = await generateOpeningFromDbNarration(name, pace, undefined, options?.entryOverride);
      if (fromDb) {
        void logAppAudit({
          kind: 'coach-surface-migrated',
          category: 'subsystem',
          source: 'openingGenerator.generateOpening',
          summary: `generation OK via DB-narration path for "${name}"`,
        });
        return { ok: true, tree: fromDb };
      }
    } catch (err) {
      void logAppAudit({
        kind: 'llm-error',
        category: 'subsystem',
        source: 'openingGenerator.generateOpening',
        summary: `DB-narration path threw for "${name}" — falling back to free-form gen: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  // 🔒 NO LLM MOVE-INVENTION (G3 — David 2026-06-05: "the only thing the
  // LLM does is speak the grounded truth handed to it"). The old
  // generateOnce / emit_walkthrough_tree path let the LLM emit an entire
  // WalkthroughTree of SAN moves from memory whenever the DB-narration
  // path returned null — i.e. ONLY for openings NOT in the Lichess DB,
  // which is exactly where G3 says the line doesn't exist and we must not
  // fabricate. It was removed by the root. The DB-narration path above is
  // the grounded primary; below is the grounded DB-only fallback that
  // synthesizes a linear walkthrough straight from the DB's canonical PGN
  // (chess.js-replayed moves, template prose — no LLM move choice). If
  // neither produces a tree the opening simply isn't in our data, and we
  // fail honestly rather than invent one (empty > invented).
  const fallbackTree = buildFallbackTreeFromDb(name, options?.entryOverride);
  if (fallbackTree) {
    void logAppAudit({
      kind: 'coach-surface-migrated',
      category: 'subsystem',
      source: 'openingGenerator.generateOpening',
      summary: `DB-narration path returned no tree for "${name}" — shipped grounded DB-only fallback walkthrough`,
    });
    return { ok: true, tree: fallbackTree };
  }
  void logAppAudit({
    kind: 'llm-error',
    category: 'subsystem',
    source: 'openingGenerator.generateOpening',
    summary: `"${name}" not in the opening DB — failing honestly (no LLM move-invention fallback)`,
  });
  return {
    ok: false,
    reason: `"${name}" isn't in our opening database. We only teach lines that exist in the Lichess data — we never invent moves.`,
  };
}

// ───────────────────────────────────────────────────────────────────
// BACKGROUND STAGE GENERATION
// ───────────────────────────────────────────────────────────────────
// User asked: "Can it generate the next level of teaching in
// background while user is doing the walkthrough?" Yes — and it
// solves three problems at once:
//   1. Reliability: 4 focused LLM calls (one per stage) instead of
//      one giant call. Each is small enough to validate strictly.
//   2. Hidden latency: the walkthrough takes 2-5 minutes; the
//      stages generate in parallel during that window.
//   3. Validation time: each stage gets focused validation, not a
//      compromise across 5 sections at once.
//
// Flow:
//   1. Main gen produces the walkthrough tree (blocking, ~30-60s).
//   2. Walkthrough starts; user engages.
//   3. generateMissingStagesInBackground fires the 4 focused calls
//      in parallel, fire-and-forget.
//   4. As each stage validates, it merges into the cached tree
//      (Dexie put with the new stage).
//   5. Stage menu re-reads the cache when entered → shows whatever
//      stages have completed.

/** The four optional stages the LLM can generate in focused calls. */
type OptionalStage = 'concepts' | 'findMove' | 'drill' | 'punish';

/** Per-stage system prompt — focused on ONE stage at a time so the
 *  LLM has plenty of token budget to generate quality content. */
/** Compute the FEN at the end of an opening's canonical PGN. Lets
 *  the stage prompt anchor the LLM at the actual position where
 *  punish setupMoves typically branch from, so it stops inventing
 *  illegal moves like "Bxf7+" when the bishop isn't on a diagonal
 *  to f7. Returns null if the PGN can't be replayed (the validator
 *  will catch it later anyway). */
function computeEndOfBookFen(openingName?: string): string | null {
  if (!openingName) return null;
  const entry = resolveOpeningEntry(openingName);
  if (!entry || entry.moves.length === 0) return null;
  try {
    const c = new Chess();
    for (const san of entry.moves) c.move(stripSanAnnotations(san));
    return c.fen();
  } catch {
    return null;
  }
}

function buildStagePositionBlock(openingName?: string): string {
  const entry = openingName ? resolveOpeningEntry(openingName) : null;
  if (!entry || entry.moves.length === 0) return '';
  const endFen = computeEndOfBookFen(openingName);
  if (!endFen) return '';
  // Trim PGN to a readable form for the prompt.
  const pgn = entry.moves.join(' ');
  return `

OPENING POSITION CONTEXT:
- Canonical name: ${entry.canonicalName}
- ECO: ${entry.eco}
- Moves to reach the end-of-book position: ${pgn}
- FEN at the end of those moves: ${endFen}

Use this position as your anchor. Stage entries' setup paths (findMove.path, drill.moves prefixes, punish.setupMoves) typically branch from this position or earlier in the line. Verify each SAN against the actual piece placement at the relevant FEN before emitting it.`;
}

/** Computed, board-true facts for every ply of the canonical line — G0 for
 *  the concepts lane (145 gate drops in 14 days: the model was READING the
 *  line itself and mis-stating where pieces stand). Each line is derived by
 *  chess.js replay, so a prose claim built from this block cannot be a
 *  board lie. */
export function buildLineFactsBlock(openingName?: string): string {
  const entry = openingName ? resolveOpeningEntry(openingName) : null;
  if (!entry || entry.moves.length === 0) return '';
  try {
    const c = new Chess();
    const facts: string[] = [];
    // EVERY ply of the line (G4.5). The 24-ply clip left the model with NO
    // computed facts past move 12 — so on a deep spine it either went silent or
    // had to invent, which is the G0 failure the block exists to prevent.
    for (const [i, raw] of entry.moves.entries()) {
      const m = c.move(stripSanAnnotations(raw));
      if (!m) break;
      const side = m.color === 'w' ? 'White' : 'Black';
      const bits = [`${side}'s ${PUNISH_PIECE_WORD[m.piece]} goes to ${m.to}`];
      if (m.captured) bits.push(`capturing the ${PUNISH_PIECE_WORD[m.captured]}`);
      if (m.san.includes('+')) bits.push('with check');
      // What the landed piece now EYES — the control vocabulary concepts
      // prose actually needs ("the knight eyes f4 and g5"). Without it the
      // model invents control claims; measured on the first probe (13
      // concepts drops survived landing-facts alone).
      if (m.piece !== 'p' && m.piece !== 'k') {
        try {
          const parts = c.fen().split(' ');
          parts[1] = m.color;
          parts[3] = '-';
          const view = new Chess(parts.join(' '));
          // NOT a narration cap — a GROUNDING ALLOWANCE, so it stays. This block
          // is the model's permission list ("the ONLY piece/square claims you
          // may make"), not something the student hears, so bounding it withholds
          // no teaching. It was briefly uncapped under G4.5 on 2026-09-16 and
          // that was a misclassification: the prod concept-gameplay audit went
          // from green to red on the next run — the computed pin invariant
          // stopped surviving the phrasing pass, which is what a longer, noisier
          // permission list does to it. Eight squares is plenty to license the
          // prose; the teaching itself is spliced, not drawn from here.
          const eyes = [...new Set(view.moves({ square: m.to, verbose: true }).map((x) => x.to))].slice(0, 8);
          if (eyes.length > 0) bits.push(`from ${m.to} it eyes ${eyes.join(', ')}`);
        } catch { /* reachability read optional */ }
      }
      facts.push(`  ${Math.floor(i / 2) + 1}${m.color === 'w' ? '.' : '…'} ${m.san} — ${bits.join('; ')}`);
    }
    if (facts.length === 0) return '';
    return `

LINE FACTS (computed by code — the ONLY piece/square claims you may make):
${facts.join('\n')}

Any claim about WHERE a piece stands, what it captures or attacks, or what square it occupies or eyes must come from the LINE FACTS above. Ideas, plans and principles may draw on the teaching/book context, but never invent a piece-on-square or control claim that is not listed. Do NOT assert who stands better or any evaluation — no engine eval is provided here.`;
  } catch {
    return '';
  }
}

/** The model prompt for the ONE prose-only stage, `concepts` (no moves). The
 *  stages with moves are DB-only — their model schemas were deleted with the
 *  model fallback (G3, 2026-10-08). */
function buildConceptsStagePrompt(openingName?: string): string {
  return `You are an expert chess coach generating ONE specific stage of an opening lesson. Output is RAW JSON — no markdown fences, no prose, no comments, no trailing commas. The first character must be \`[\` and the last must be \`]\`.

Schema:
Output a JSON array of ConceptCheckQuestion objects:
interface ConceptCheckQuestion {
  prompt: string;            // Big-idea question, e.g. "Why does the Vienna play 2.Nc3 instead of 2.Nf3?"
  multiSelect?: boolean;     // true if multiple choices are correct
  choices: { text: string; correct: boolean; explanation: string }[];
}
Aim for 3-5 questions. Test the IDEA behind the opening, not memorization. Mix single-select and multi-select. Multi-select questions need 2+ correct choices.

CRITICAL:
- Coach voice: conversational, pedagogically clear.
- Single-select questions (multiSelect omitted or false) need EXACTLY ONE correct choice. If 2+ choices are correct, set multiSelect: true on that question.
- Output JSON only. Validation pipeline rejects anything else.${buildStageTeachingBlock(openingName)}${buildBookSourceBlock(openingName)}${buildStagePositionBlock(openingName)}${buildLineFactsBlock(openingName)}`;
}

// ─── DB-narration stage generators ──────────────────────────────────
// Mirror of the walkthrough's DB-narration inversion: code provides
// the move sequences (legal by DB construction) and chess.js confirms
// FENs; the LLM only writes labels and short prose. Eliminates the
// "illegal SAN" repair class for `drill` and `findMove` stages
// entirely. `concepts` is already prose-only (no moves to invert) and
// `punish` is tactical (its moves are by definition NOT in the DB),
// so neither gets a DB path here.
//
// The fallback is the existing free-form LLM stage gen if a DB path
// can't produce enough entries (e.g. a niche opening with no sibling
// extensions). All audit logs tag which path produced the stage.

const DRILL_LABEL_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['lines'],
  properties: {
    lines: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'subtitle'],
        properties: {
          name: { type: 'string' },
          subtitle: { type: 'string' },
        },
      },
    },
  },
};

interface DrillLabelOutput {
  lines: { name: string; subtitle: string }[];
}

const FIND_MOVE_LABEL_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['questions'],
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        required: ['prompt', 'candidates'],
        properties: {
          prompt: { type: 'string' },
          candidates: {
            type: 'array',
            items: {
              type: 'object',
              required: ['label', 'explanation'],
              properties: {
                label: { type: 'string' },
                explanation: { type: 'string' },
              },
            },
          },
        },
      },
    },
  },
};

interface FindMoveLabelOutput {
  questions: {
    prompt: string;
    candidates: { label: string; explanation: string }[];
  }[];
}

/** Generate `drill` stage entries by pulling top sibling sub-variations
 *  from the Lichess DB (with their middlegame extensions) and asking
 *  the LLM ONLY for a display name + subtitle per line. Eliminates
 *  every "illegal SAN" failure mode for this stage. Returns null when
 *  the DB doesn't have enough sub-variations to populate a useful set
 *  — the caller falls back to the free-form LLM gen path. */
async function generateDrillFromDb(
  openingName: string,
): Promise<DrillLine[] | null> {
  const entry = resolveOpeningEntry(openingName);
  if (!entry || entry.moves.length === 0) return null;
  // 🔒 THE SPINE IS THE POSITION THE BRANCHES LEAVE FROM (2026-12-06). The
  // drill used the walkthrough's spine, which for a family runs 16-20 plies
  // deep, and asked only for "<name>, <sub>" children, which a family does not
  // have — its sub-lines are "<name>: <sub>". So no family (Vienna, Sicilian,
  // Caro-Kann, French, Ruy Lopez, the Italian) ever had a drill, and the stage
  // failed in silence. The spine is the name's own shortest line, and a family
  // with no comma children drills its colon children.
  const refPgn = shortestSameNamePgn(entry.canonicalName) ?? entry.moves.join(' ');
  const spineMoves = refPgn.split(/\s+/).filter(Boolean);
  let branches = findSiblingExtensionBranches(entry.canonicalName, refPgn);
  if (branches.length === 0 && !entry.canonicalName.includes(':')) {
    branches = findSiblingExtensionBranches(entry.canonicalName, refPgn, ': ');
  }
  if (branches.length === 0) return null;
  const studentSide = inferStudentSideFromName(entry.canonicalName);
  // NOT a narration cap (G4.5): this sizes an EXERCISE SET, it does not decide
  // what the coach says about a position. Nothing computed is withheld from the
  // student — the drill simply carries five lines. Raising it is a pedagogy +
  // generation-cost decision, not a G4.5 fix.
  const picked = branches.slice(0, 5);
  // Build the line skeletons from the DB (legal by construction).
  const lines = picked.map((b) => ({
    branchSan: b.san,
    branchLabel: b.label,
    moves: [...spineMoves, b.san, ...b.extensionMoves],
  }));

  const systemPrompt = `You are an expert chess coach labelling drill lines. For EACH line below, output:
- name: 4-8 words. Lead with the canonical sub-variation name (e.g. "English Attack — Najdorf Sicilian").
- subtitle: 3-7 words capturing the strategic flavor (e.g. "Sharp kingside pawn-storm" or "Quiet positional setup").

The move sequences come from the Lichess opening database — DO NOT alter them, do NOT repeat them in the labels. Output ONLY via the tool.\n\n${perspectiveRule('student', studentSide)}${buildStageTeachingBlock(entry.canonicalName)}`;

  const userPrompt = `Opening: ${entry.canonicalName} (${entry.eco})
Student plays: ${studentSide}

Lines (in order — emit one { name, subtitle } per line):
${lines
  .map(
    (l, i) =>
      `${i + 1}. "${l.branchLabel}" — entry move ${l.branchSan}; full sequence: ${l.moves.join(' ')}`,
  )
  .join('\n')}

Emit a JSON object: { lines: [ ${lines.length} entries, in the same order ] }.`;

  let labels: DrillLabelOutput;
  try {
    const result = await getCoachStructuredResponse(
      [{ role: 'user', content: userPrompt }],
      systemPrompt,
      'chat_response',
      1024,
      'emit_drill_labels',
      'Emit display labels for opening drill lines.',
      DRILL_LABEL_SCHEMA,
    );
    labels = result as DrillLabelOutput;
  } catch (err) {
    void logAppAudit({
      kind: 'llm-error',
      category: 'subsystem',
      source: 'openingGenerator.generateDrillFromDb',
      summary: `drill-label LLM call failed for "${openingName}" — using template names: ${err instanceof Error ? err.message : String(err)}`,
    });
    labels = {
      lines: lines.map((l) => ({
        name: `${entry.canonicalName} — ${l.branchLabel}`,
        subtitle: l.branchLabel,
      })),
    };
  }

  return lines.map((l, i) => {
    const lab = labels.lines?.[i];
    return {
      name: (lab?.name?.trim()) || `${entry.canonicalName} — ${l.branchLabel}`,
      subtitle: (lab?.subtitle?.trim()) || l.branchLabel,
      moves: l.moves,
      studentSide,
    };
  });
}

/** Generate `findMove` stage entries by walking the canonical spine
 *  and picking branchpoints — positions where multiple DB-named
 *  openings diverge. The "correct" candidate is the canonical SAN
 *  (the move that keeps the student in their named opening); the
 *  distractors are sibling SANs that lead to DIFFERENT named
 *  openings. The LLM only writes the prompt + per-candidate label
 *  and explanation. No SANs are LLM-emitted, eliminating the legal-
 *  move bug class for this stage. */
async function generateFindMoveFromDb(
  openingName: string,
): Promise<FindMoveQuestion[] | null> {
  const entry = resolveOpeningEntry(openingName);
  if (!entry || entry.moves.length === 0) return null;
  const shortPgn = findShortestCanonicalPgn(entry.canonicalName);
  const spineMoves = shortPgn
    ? shortPgn.split(/\s+/).filter(Boolean)
    : entry.moves;
  const studentSide = inferStudentSideFromName(entry.canonicalName);

  // Walk the spine. At each ply where the studentSide moves, query
  // the DB for sibling SANs at that ply. If 2+, it's a branchpoint.
  type Branchpoint = {
    pathBeforeMove: string[];
    correctSan: string;
    distractors: { san: string; openingName: string; eco: string }[];
    movedBy: 'white' | 'black';
    plyIndex: number;
  };
  const branchpoints: Branchpoint[] = [];
  for (let i = 0; i < spineMoves.length; i += 1) {
    const movedBy: 'white' | 'black' = i % 2 === 0 ? 'white' : 'black';
    if (movedBy !== studentSide) continue;
    const prefix = spineMoves.slice(0, i);
    const continuations = findContinuationsAtPly(prefix);
    if (continuations.size < 2) continue;
    const correctSan = spineMoves[i];
    if (!continuations.has(correctSan)) continue; // safety
    const distractors: Branchpoint['distractors'] = [];
    for (const [san, info] of continuations) {
      if (san === correctSan) continue;
      distractors.push({ san, openingName: info.name, eco: info.eco });
    }
    if (distractors.length === 0) continue;
    // Cap at 3 distractors. Prefer ones whose representative opening
    // has the SHORTEST name (the bare-line entries — Sicilian, French,
    // etc. — make cleaner distractors than deep sub-variations).
    distractors.sort((a, b) => a.openingName.length - b.openingName.length);
    branchpoints.push({
      pathBeforeMove: prefix,
      correctSan,
      distractors: distractors.slice(0, 3),
      movedBy,
      plyIndex: i,
    });
  }
  if (branchpoints.length === 0) return null;
  // Cap at 5 branchpoints. Prefer the ones DEEPEST in the spine
  // (later plies — those are the more specific decisions of the
  // named opening, the ones the student actually needs to memorize).
  branchpoints.sort((a, b) => b.plyIndex - a.plyIndex);
  // Same class as the drill stage above: an EXERCISE-SET size, not a cap on
  // what gets stated. Deepest-first selection, then earliest-first for flow.
  const picked = branchpoints.slice(0, 5).reverse();

  const systemPrompt = `You are an expert chess coach writing find-the-move puzzles. For each branchpoint below, output:
- prompt: ONE sentence framing the question. Mention whose turn and the strategic context. Examples:
  • "Black has just played 4...Nc6. What's White's signature move to enter the Italian?"
  • "After 1.e4 c5 2.Nf3, what does Black play to set up a Najdorf-style structure?"
- candidates: for EACH candidate (in the SAME ORDER as given), write:
    label: 2-6 words tagging the move's idea ("eyes f7", "claims the center", "entering the Spanish")
    explanation: ONE sentence explaining why it's right or what other opening it heads into.

The SANs and the correct answer are GIVEN — DO NOT alter them, do NOT add candidates, do NOT change the order. Just label + explain. Output ONLY via the tool.\n\n${perspectiveRule('student', studentSide)}${buildStageTeachingBlock(entry.canonicalName)}`;

  const userPrompt = `Opening: ${entry.canonicalName} (${entry.eco})
Student plays: ${studentSide}

Branchpoints (emit one question per branchpoint, in order):
${picked
  .map((bp, i) => {
    const moveNum = Math.floor(bp.plyIndex / 2) + 1;
    const dotted = bp.movedBy === 'white' ? `${moveNum}.` : `${moveNum}…`;
    const path = bp.pathBeforeMove.length > 0
      ? bp.pathBeforeMove.join(' ')
      : '(starting position)';
    const candidatesList = [
      { san: bp.correctSan, isCorrect: true, opening: entry.canonicalName },
      ...bp.distractors.map((d) => ({
        san: d.san,
        isCorrect: false,
        opening: d.openingName,
      })),
    ];
    return `${i + 1}. After ${path} — ${bp.movedBy} to move ${dotted}? Candidates (in order):
${candidatesList.map((c, j) => `   ${String.fromCharCode(97 + j)}) ${c.san} → ${c.opening}${c.isCorrect ? ' [CORRECT]' : ''}`).join('\n')}`;
  })
  .join('\n\n')}

Emit a JSON object: { questions: [ ${picked.length} entries, in the same order, each with prompt + candidates labels in the same order as listed above ] }.`;

  let labels: FindMoveLabelOutput;
  try {
    const result = await getCoachStructuredResponse(
      [{ role: 'user', content: userPrompt }],
      systemPrompt,
      'chat_response',
      2048,
      'emit_findmove_labels',
      'Emit prompt + candidate labels for find-the-move puzzles.',
      FIND_MOVE_LABEL_SCHEMA,
    );
    labels = result as FindMoveLabelOutput;
  } catch (err) {
    void logAppAudit({
      kind: 'llm-error',
      category: 'subsystem',
      source: 'openingGenerator.generateFindMoveFromDb',
      summary: `findMove-label LLM call failed for "${openingName}" — using template labels: ${err instanceof Error ? err.message : String(err)}`,
    });
    labels = {
      questions: picked.map(() => ({
        prompt: '',
        candidates: [],
      })),
    };
  }

  // Map back to FindMoveQuestion[].
  return picked.map((bp, i) => {
    const moveNum = Math.floor(bp.plyIndex / 2) + 1;
    const dotted = bp.movedBy === 'white' ? `${moveNum}.` : `${moveNum}…`;
    const labelEntry = labels.questions?.[i];
    const fallbackPrompt = `${bp.movedBy === 'white' ? 'White' : 'Black'} to play ${dotted} What's the move?`;
    const candidates = [
      {
        san: bp.correctSan,
        label: labelEntry?.candidates?.[0]?.label?.trim() || `${bp.correctSan} — ${entry.canonicalName}`,
        correct: true,
        explanation:
          labelEntry?.candidates?.[0]?.explanation?.trim() ||
          `${bp.correctSan} is the canonical move into the ${entry.canonicalName}.`,
      },
      ...bp.distractors.map((d, j) => ({
        san: d.san,
        label:
          labelEntry?.candidates?.[j + 1]?.label?.trim() ||
          `${d.san} — ${d.openingName}`,
        correct: false,
        explanation:
          labelEntry?.candidates?.[j + 1]?.explanation?.trim() ||
          `${d.san} heads into the ${d.openingName} instead — a different opening.`,
      })),
    ];
    return {
      path: bp.pathBeforeMove,
      prompt: labelEntry?.prompt?.trim() || fallbackPrompt,
      candidates,
    };
  });
}

// ─── Punish-stage DB inversion ──────────────────────────────────────
// Pulls real opening-tagged tactical puzzles from the Lichess puzzle
// database (`src/data/puzzles.json`, 15K curated entries) and turns
// them into PunishLesson objects. Code provides every move (the
// puzzle's UCI sequence converted to SAN) and every distractor
// (chess.js legal moves at the post-inaccuracy FEN, scored to prefer
// captures/checks/developing moves so they look tempting). The LLM
// only writes:
//   - lesson `name` (4-8 words tying it to the opening + the tactic)
//   - `whyBad` (2 sentences on the opponent's mistake — the SETUP)
//   - `whyPunish` (2 sentences on why the tactic works — the IDEA)
//   - per-distractor `label` + `explanation`
//   - per-followup `idea`
//
// David's principle: "the DB is the brain." Punish lessons are
// grounded in real master-game puzzles tagged with the opening, with
// the puzzle's themes (mate, fork, sacrifice, hangingPiece) telling
// the LLM what tactical motif it's narrating. The opening's family
// (Italian → Bxf7+ themes; Caro-Kann → tempo/structure punishments)
// shapes the prose framing. No moves are LLM-emitted.

export interface RawPuzzle {
  id: string;
  fen: string;
  moves: string;
  rating: number;
  themes: string[];
  openingTags: string | string[] | null;
  popularity: number;
  nbPlays: number;
}

const PUNISH_PUZZLE_THEMES = new Set([
  'mate', 'mateIn1', 'mateIn2', 'mateIn3',
  'fork', 'pin', 'skewer', 'discoveredAttack',
  'hangingPiece', 'trappedPiece', 'sacrifice',
  'attraction', 'deflection', 'doubleAttack',
  'kingsideAttack', 'queensideAttack', 'attackingF2F7',
  'xRayAttack',
]);

const PUNISH_LABEL_SCHEMA: Record<string, unknown> = {
  type: 'object',
  required: ['lessons'],
  properties: {
    lessons: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'whyBad', 'whyPunish', 'distractors'],
        properties: {
          name: { type: 'string' },
          whyBad: { type: 'string' },
          shortWhyBad: { type: 'string' },
          whyPunish: { type: 'string' },
          shortWhyPunish: { type: 'string' },
          distractors: {
            type: 'array',
            items: {
              type: 'object',
              required: ['label', 'explanation'],
              properties: {
                label: { type: 'string' },
                explanation: { type: 'string' },
              },
            },
          },
          followupIdeas: {
            type: 'array',
            items: { type: 'string' },
          },
          shortFollowupIdeas: {
            type: 'array',
            items: { type: 'string' },
          },
        },
      },
    },
  },
};

interface PunishLabelOutput {
  lessons: {
    name: string;
    whyBad: string;
    shortWhyBad?: string;
    whyPunish: string;
    shortWhyPunish?: string;
    distractors: { label: string; explanation: string }[];
    followupIdeas?: string[];
    shortFollowupIdeas?: string[];
  }[];
}

/** Tags from the Lichess puzzle DB use underscore-separated names
 *  ("Italian_Game", "Sicilian_Defense_Najdorf_Variation"). Our
 *  canonical names use ":" + spaces. Convert and match generously:
 *  the puzzle tag must equal one of the canonical-derived forms OR
 *  start with one of them + "_" (so a "Najdorf" lesson catches both
 *  the bare Najdorf and any sub-variation like "Najdorf_English_Attack"). */
function puzzleTagsMatchOpening(
  puzzleTags: string[],
  canonicalName: string,
): boolean {
  // Lichess tag normalization: strip apostrophes ("King's" → "Kings",
  // "Bishop's" → "Bishops"), turn ":" + spaces into "_". Spot-checked
  // against the DB: tags use "Bishops_Opening" / "Kings_Gambit"
  // / "Queens_Gambit_Declined" — no apostrophes anywhere.
  const normalize = (s: string): string =>
    s.replace(/['']/g, '').replace(/[: ]+/g, '_');
  const candidates = new Set<string>();
  // Full canonical: "Sicilian Defense: Najdorf Variation"
  candidates.add(normalize(canonicalName));
  // Drop the colon-suffix: "Sicilian Defense" / "Bishop's Opening"
  const colonIdx = canonicalName.indexOf(':');
  if (colonIdx > 0) {
    candidates.add(normalize(canonicalName.slice(0, colonIdx).trim()));
  }
  // For Najdorf/Dragon/etc named after the colon, also try the
  // sub-variation name alone — Lichess sometimes tags only the
  // family ("Sicilian_Defense") without the variation, but we want
  // to match family-tagged puzzles for variation lessons too.
  for (const tag of puzzleTags) {
    for (const cand of candidates) {
      if (tag === cand) return true;
      if (tag.startsWith(cand + '_')) return true;
    }
  }
  return false;
}

function tagsOfPuzzle(p: RawPuzzle): string[] {
  if (!p.openingTags) return [];
  if (Array.isArray(p.openingTags)) return p.openingTags;
  return p.openingTags.split(/\s+/).filter(Boolean);
}

/** Convert a UCI move string ("e2e4", "e7e8q") to SAN by playing it
 *  on the given Chess instance. Mutates `chess` (advances the
 *  position). Returns the SAN string, or null if illegal. */
function uciToSan(chess: Chess, uci: string): string | null {
  if (uci.length < 4) return null;
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length >= 5 ? uci[4] : undefined;
  try {
    const move = chess.move({ from, to, promotion });
    return move.san;
  } catch {
    return null;
  }
}

/** Score a candidate distractor SAN at the post-inaccuracy FEN to
 *  pick "tempting but wrong" alternatives. Captures + checks +
 *  developing moves rank high. Edge pawn moves and king shuffles
 *  rank low. The puzzle solution itself is excluded by the caller. */
function scoreDistractor(san: string): number {
  let score = 0;
  if (san.includes('x')) score += 3; // capture
  if (san.includes('+') || san.includes('#')) score += 2; // check
  // Knight or bishop development (uppercase first char, dest is in
  // central or near-central squares).
  if (/^[NB]/.test(san)) {
    const dest = san.match(/[a-h][1-8]/g)?.slice(-1)[0];
    if (dest) {
      const file = dest[0];
      const rank = parseInt(dest[1], 10);
      // d4-e5 / d5-e4 central squares get +2; c-d-e-f files +1;
      // edge files (a/h) get -1.
      if (['d', 'e'].includes(file) && rank >= 3 && rank <= 6) score += 2;
      else if (['c', 'd', 'e', 'f'].includes(file)) score += 1;
      else if (['a', 'h'].includes(file)) score -= 1;
    }
  }
  // King move that isn't castling = bad sign.
  if (/^K[a-h]/.test(san) && !san.startsWith('O-O')) score -= 2;
  // a- or h-file pawn push without capture = unlikely to be tempting.
  if (/^[ah][2-7]$/.test(san)) score -= 2;
  return score;
}

interface PreparedPunishLesson {
  setupFen: string;
  inaccuracy: string;
  punishment: string;
  followup: { san: string }[];
  distractors: { san: string }[];
  themes: string[];
  rating: number;
  /** 🔒 THE SEAT THIS PUZZLE PUTS THE STUDENT IN — COMPUTED, never assumed.
   *  A Lichess puzzle carries the opening's tag whichever side is solving, so
   *  half of them hand a Scandinavian student White's pieces. The solver moves
   *  SECOND (moves[0] is the opponent's blunder), so the seat is exactly the
   *  side to move after the inaccuracy. See the filter in generatePunishFromDb. */
  studentColor: 'white' | 'black';
  /** Code-computed board facts — the ONLY claims the label prose may make.
   *  See computePunishFacts. */
  computedFacts: string;
}

const PUNISH_PIECE_WORD: Record<string, string> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king',
};
const PUNISH_PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };

/** G0 for the punish labels (2026-08-06, after the trip-rate ranking put this
 *  lane FIRST — 133 narrationGate drops in 14 days). The prompt used to hand
 *  the model a raw FEN and ask it to work out WHY the move loses — asking an
 *  LLM to read a FEN is asking it to decide board facts, and the gate drops
 *  proved it can't. Every claim the prose needs is computed HERE with
 *  chess.js + detectTactics (ground-truth-audited the same day: 49,725
 *  description claims, zero false) and injected as the only permissible
 *  assertions. The model phrases; it does not read the board. */
export function computePunishFacts(
  postInaccuracyFen: string,
  punishment: string,
  followup: { san: string }[],
  distractors: { san: string }[],
): string {
  const lines: string[] = [];
  try {
    const base = new Chess(postInaccuracyFen);
    const student = base.turn();
    // 1. What is ON the board for the punisher — the detector's audited prose.
    try {
      const t = detectTactics(postInaccuracyFen);
      // NO CAP (CLAUDE.md G4.5, David 2026-09-16). These are the detector's
      // audited facts about the punishing position — if four tactics are on the
      // board the student hears four. Truncating at three was thrift, and the
      // fourth was as true as the first.
      for (const tac of t.tactics.filter((x) => x.beneficiary === student)) {
        lines.push(tac.description);
      }
      for (const h of t.hangingPieces.filter((x) => x.color !== student)) {
        lines.push(`the opponent's ${PUNISH_PIECE_WORD[h.piece] ?? 'piece'} on ${h.square} is undefended`);
      }
    } catch { /* detector optional */ }
    // 2. The punishing move's mechanics + the sequence's material arithmetic.
    const seq = new Chess(postInaccuracyFen);
    const first = seq.move(punishment);
    if (first) {
      const mech: string[] = [];
      // Its SAN already says a capture ("Nxe5" is spoken "knight takes e5"),
      // so a capture is never said again after it (David 2026-10-30: "queen
      // takes d8, takes the queen") — what the sequence wins follows below.
      if (first.san.includes('#')) mech.push('is checkmate');
      else if (first.san.includes('+')) mech.push('gives check');
      if (mech.length === 0 && !first.captured) mech.push('is a quiet move');
      lines.push(mech.length ? `the punishing move ${first.san} ${mech.join(' and ')}` : `the punishing move is ${first.san}`);
      // What the sequence wins is the ONE ledger rule (WO-OUTCOME-01): its
      // settled net where it ends — never a raw sum of captures.
      const proof = proofCut(postInaccuracyFen, [first.san, ...followup.map((f) => f.san)], student);
      if (proof?.mate) lines.push('the sequence ends in checkmate');
      else if (proof?.ledger && proof.ledger.netPawns >= 2) {
        lines.push(`over the full sequence the student comes out ${proof.ledger.netPawns} points of material ahead`);
      }
    }
    // 3. Why each distractor fails — computed, not guessed.
    const mateAvailable = (() => {
      try { return new Chess(postInaccuracyFen).moves().some((m) => m.includes('#')); } catch { return false; }
    })();
    for (const d of distractors) {
      try {
        const probe = new Chess(postInaccuracyFen);
        const m = probe.move(d.san);
        if (!m) continue;
        const why: string[] = [];
        if (mateAvailable && !m.san.includes('#')) why.push('misses the available checkmate');
        // Does the moved piece land where a CHEAPER enemy piece can take it?
        const enemy = student === 'w' ? 'b' : 'w';
        // The board with the enemy to move — the one null-move rule; no such
        // board, no safety read.
        const enemyFen = sideToMoveAs(probe.fen(), enemy);
        if (enemyFen) {
          try {
            const enemyView = new Chess(enemyFen);
            const takers = enemyView.moves({ verbose: true }).filter((x) => x.to === m.to);
            const cheapest = Math.min(...takers.map((x) => PUNISH_PIECE_VALUE[x.piece] ?? 99));
            const moverVal = PUNISH_PIECE_VALUE[m.piece] ?? 0;
            // chess.js answers `isAttacked` for either side whatever the turn.
            const defended = takers.length > 0 && probe.isAttacked(m.to, student);
            if (takers.length > 0 && (cheapest < moverVal || !defended)) {
              why.push(`the ${PUNISH_PIECE_WORD[m.piece]} can simply be captured on ${m.to}`);
            }
          } catch { /* skip the safety read */ }
        }
        if (why.length === 0) why.push(m.captured ? 'wins less than the main move' : 'does not create a threat');
        lines.push(`distractor ${d.san}: ${why.join('; ')}`);
      } catch { /* illegal — skip */ }
    }
  } catch { /* facts are a constraint, never a blocker */ }
  return lines.length > 0 ? lines.map((l) => `    • ${l}`).join('\n') : '    • (no computed facts — describe only the moves given)';
}

/** Walk one Lichess puzzle into a PunishLesson skeleton.
 *  Returns null when the puzzle's UCI sequence doesn't replay
 *  cleanly or when we can't generate at least 2 distractors. */
/**
 * 🔒 WHICH SEAT A PUZZLE PUTS THE STUDENT IN — read off the board, never taken
 * from the opening tag.
 *
 * A Lichess puzzle's `fen` is the position BEFORE the opponent's blunder;
 * `moves[0]` is that blunder and `moves[1]` is the solution the student plays.
 * So the student's colour is simply the side to move once the blunder is on the
 * board. Exported because the gate must measure the SAME function production
 * uses — a second copy of this rule in a test is a rule that can drift.
 *
 * Returns null when the sequence does not replay (G3: an unplayable puzzle
 * teaches nothing).
 */
export function punishStudentColor(puzzleFen: string, uciMoves: readonly string[]): 'white' | 'black' | null {
  if (uciMoves.length < 2) return null;
  try {
    const c = new Chess(puzzleFen);
    const m = uciMoves[0];
    if (!c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m.slice(4) || undefined })) return null;
    return c.turn() === 'w' ? 'white' : 'black';
  } catch {
    return null;
  }
}

export function preparePunishFromPuzzle(p: RawPuzzle): PreparedPunishLesson | null {
  const uciMoves = p.moves.split(/\s+/).filter(Boolean);
  if (uciMoves.length < 2) return null; // need at least inaccuracy + punishment
  const chess = new Chess(p.fen);
  // moves[0] = inaccuracy (opponent's bad move from puzzle.fen)
  const inaccuracy = uciToSan(chess, uciMoves[0]);
  if (!inaccuracy) return null;
  const postInaccuracyFen = chess.fen();
  // moves[1] = punishment (student's reply)
  const punishment = uciToSan(chess, uciMoves[1]);
  if (!punishment) return null;
  // moves[2..] = followup
  const followup: { san: string }[] = [];
  for (let i = 2; i < uciMoves.length; i += 1) {
    const san = uciToSan(chess, uciMoves[i]);
    if (!san) break;
    followup.push({ san });
  }
  // Distractors: chess.js legal moves at post-inaccuracy FEN, score
  // and pick top 3 (excluding the punishment itself).
  const probe = new Chess(postInaccuracyFen);
  const legal = probe.moves();
  const candidates = legal
    .filter((san) => san !== punishment)
    .map((san) => ({ san, score: scoreDistractor(san) }))
    .sort((a, b) => b.score - a.score);
  const distractors = candidates.slice(0, 3).map((c) => ({ san: c.san }));
  if (distractors.length < 2) return null; // need at least 2 alternatives
  return {
    setupFen: p.fen,
    inaccuracy,
    punishment,
    followup,
    distractors,
    themes: p.themes,
    rating: p.rating,
    // The side to move once the opponent has blundered IS the student here —
    // they play `punishment`. ONE implementation of the rule, shared with the gate.
    studentColor: punishStudentColor(p.fen, uciMoves) ?? (new Chess(postInaccuracyFen).turn() === 'w' ? 'white' : 'black'),
    computedFacts: computePunishFacts(postInaccuracyFen, punishment, followup, distractors),
  };
}

/** Generate `punish` stage entries by mining the Lichess puzzle DB.
 *  Filters to puzzles tagged with the canonical opening's name
 *  family AND carrying punish-style tactical themes. Each surviving
 *  puzzle becomes a PunishLesson skeleton (positions + moves +
 *  distractors all from data); the LLM only labels the prose. */
async function generatePunishFromDb(
  openingName: string,
): Promise<PunishLesson[] | null> {
  const entry = resolveOpeningEntry(openingName);
  if (!entry || entry.moves.length === 0) return null;

  const puzzles = puzzleData as RawPuzzle[];
  const matching = puzzles.filter((p) => {
    const tags = tagsOfPuzzle(p);
    if (tags.length === 0) return false;
    if (!puzzleTagsMatchOpening(tags, entry.canonicalName)) return false;
    if (!p.themes.some((t) => PUNISH_PUZZLE_THEMES.has(t))) return false;
    if (p.popularity < 70) return false;
    if (p.nbPlays < 80) return false;
    return true;
  });
  if (matching.length === 0) return null;
  // Sort: popularity desc, then rating asc (easier first for teaching).
  matching.sort((a, b) => {
    if (b.popularity !== a.popularity) return b.popularity - a.popularity;
    return a.rating - b.rating;
  });

  // 🔒 ONE SEAT PER STAGE — the student never plays the other side's pieces.
  //
  // Found reading a real prod lesson (2026-09-17). A student being taught the
  // Scandinavian as BLACK heard:
  //
  //   "One last game against a 1600 who trots out the Scandinavian, meeting
  //    YOUR KING-PAWN with an immediate strike in the center."
  //
  // — which is only true from White's chair. The seat was not mis-inferred:
  // `inferStudentSideFromName` returns 'black' for every Scandinavian name.
  // The batch was mixed. A Lichess puzzle carries the opening's tag whoever is
  // solving, and NOTHING here filtered on that, so the prompt declared one seat
  // over lessons that had two. The model, handed a FEN with White to move and a
  // White punishing move, wrote from White's chair — correctly for that lesson,
  // and wrong for the lesson the student asked for.
  //
  // MEASURED over 33 openings and 2,530 tag-matching puzzles: 50.8% seated the
  // student on the WRONG side. A coin flip. Filtering costs 2 of the 33 their
  // punish stage (Catalan, Benko) — the honest price, and empty beats a drill
  // that teaches the opponent's side of the student's own opening.
  const studentSide = inferStudentSideFromName(entry.canonicalName);
  const prepared: PreparedPunishLesson[] = [];
  for (const p of matching) {
    if (prepared.length >= 5) break;
    const lesson = preparePunishFromPuzzle(p);
    if (!lesson) continue;
    if (lesson.studentColor !== studentSide) continue;
    prepared.push(lesson);
  }
  if (prepared.length < 2) return null; // not enough to make a stage

  // Single LLM call: prose labels for all lessons, describing THE POSITION
  // GIVEN and nothing else.
  //
  // 🚨 These are NOT the opening's trap lines. They are tactics from games that
  // merely carried this opening's ECO tag, and `setupFen` is routinely move 14+
  // — long past any theory. The prompt used to say "tie it back to the opening's
  // character (Italian's Bc4-and-Ng5 pressure on f7, …)", which INSTRUCTED the
  // model to assert a relationship it has no way to check. David's 2026-08-05
  // prod run is what that produces: on a move-14 position from a stranger's
  // game, "Black's Bxh1 grabs a rook but completely ignores the bishop's-opening
  // pressure White has built on f7." There was no bishop's-opening pressure.
  //
  // The board gate did fire on the neighbouring sentences (audit findings
  // 50-57, several dropping to kept:"") and could not catch this one, because
  // "the opening's pressure" names no square and so is not a checkable claim.
  // That is G0 exactly: the cure is not another gate, it is not asking for the
  // invention. The model gets the FEN, the moves and the themes — enough to
  // describe what is actually on the board — and is told the opening name is
  // provenance, not a fact about this position.
  //
  // `buildStageTeachingBlock` is DROPPED here for the same reason. It was
  // injecting ~4KB of the opening's corpus teaching (audit findings 102-105)
  // into a prompt about positions the opening never reaches, which is the
  // conflation with the volume turned up. It stays on every stage that IS the
  // opening — only this puzzle-derived one loses it.
  const systemPrompt = `You are an expert chess coach narrating tactical lessons drawn from real games. The student plays ${studentSide} — in EVERY lesson below, without exception, and each lesson's own block restates it.

THESE POSITIONS ARE NOT OPENING THEORY. Each one is a middlegame position from a game that happened to begin with the ${entry.canonicalName}, often more than ten moves earlier. The opening name is PROVENANCE ONLY. Never claim the position shows that opening's ideas, pressure, structure or plans, and never name the opening as the reason a move works — you cannot see how this position was reached, so any such claim would be invented. Describe ONLY what the given FEN shows.

For each lesson below, output:
- name: 4-8 words naming the mistake and the tactic, from the position itself. Examples:
  • "Knight grabs f7 — fork on the queen"
  • "Careless Ngf6?? — Nd6 is mate"
  • "The loose bishop invites a sack"
- whyBad: 1-2 sentences on WHY the opponent's move loses, in terms of the pieces and squares ON THIS BOARD — what it leaves undefended, what line it opens, what square it stops covering.
- shortWhyBad: REQUIRED ≤28-word compression of whyBad for the Brief Coach Narration setting. Preserve the KEY tactical / positional reason the move loses.
- whyPunish: 1-2 sentences on the punishing IDEA — sacrifice for tempo, fork the queen, exploit the loose bishop, etc. Reference the puzzle's themes when natural ("a classic Bxf7+ sac that wins the queen by deflection").
- shortWhyPunish: REQUIRED ≤28-word compression of whyPunish for Brief mode.
- distractors: for EACH distractor (in the SAME ORDER given), write a short label (2-5 words) and a 1-sentence explanation of why it doesn't work or doesn't punish as well.
- followupIdeas: ONE short sentence per followup move (in order) describing the tactical thread — "rook lifts to win the queen", "the king is dragged into the open", etc.
- shortFollowupIdeas: parallel array — for EACH followup move, a ≤18-word Brief-mode variant of the matching followupIdea.

Each lesson carries a COMPUTED BOARD FACTS block. Those facts were verified against the board by code — they are the ONLY board claims you may make. Phrase them naturally; never assert a piece, square, capture, threat or material count that is not in the block. If the block doesn't mention it, you don't know it.

The SANs and FENs are GIVEN by the puzzle database — DO NOT alter them, do NOT add or reorder distractors, do NOT invent moves. Just write the prose. Output ONLY via the tool.

${perspectiveRule('student', studentSide)}`;

  const lessonsBlock = prepared
    .map((l, i) => {
      const themesLine = l.themes.join(', '); // every computed theme (G4.5)
      return `Lesson ${i + 1} (rating ${l.rating}; the student plays ${l.studentColor} and makes the punishing move; themes: ${themesLine}):
  setupFen: ${l.setupFen}
  Opponent's mistake (inaccuracy): ${l.inaccuracy}
  Punishing move: ${l.punishment}
  COMPUTED BOARD FACTS (your only permissible board claims):
${l.computedFacts}
  Distractors (in order — write label + explanation for each):
${l.distractors.map((d, j) => `    ${String.fromCharCode(97 + j)}) ${d.san}`).join('\n')}
  Followup moves after the punishment (in order):
${l.followup.length > 0 ? l.followup.map((f, j) => `    ${j + 1}. ${f.san}`).join('\n') : '    (none)'}`;
    })
    .join('\n\n');

  // No canonical line here — handing the model the opening's move list next to
  // a move-14 puzzle FEN invites it to narrate the two as one line. The FEN in
  // each lesson block is the only position it may describe.
  const userPrompt = `Games in this set opened with: ${entry.canonicalName} (${entry.eco}) — provenance only, not the position.
Student plays: ${studentSide}

${prepared.length} lessons to label (in order):

${lessonsBlock}

Emit a JSON object: { lessons: [ ${prepared.length} entries, in the same order, each with { name, whyBad, whyPunish, distractors[${prepared.map((l) => l.distractors.length).join('/')}], followupIdeas? } ] }.`;

  let labels: PunishLabelOutput;
  try {
    const result = await getCoachStructuredResponse(
      [{ role: 'user', content: userPrompt }],
      systemPrompt,
      'chat_response',
      // Each lesson's prose ≈ 80-120 tokens × 5 lessons ≈ 600 tokens
      // plus distractor explanations ≈ 60 tokens × 15 = 900 tokens.
      // 3K cap is generous.
      3072,
      'emit_punish_labels',
      'Emit prose labels for puzzle-derived punish lessons.',
      PUNISH_LABEL_SCHEMA,
    );
    labels = result as PunishLabelOutput;
  } catch (err) {
    void logAppAudit({
      kind: 'llm-error',
      category: 'subsystem',
      source: 'openingGenerator.generatePunishFromDb',
      summary: `punish-label LLM call failed for "${openingName}" — using template prose: ${err instanceof Error ? err.message : String(err)}`,
    });
    labels = {
      lessons: prepared.map(() => ({
        name: '',
        whyBad: '',
        whyPunish: '',
        distractors: [],
        followupIdeas: [],
      })),
    };
  }

  return prepared.map((l, i) => {
    const lab = labels.lessons?.[i];
    const themePrimary = l.themes.find((t) => PUNISH_PUZZLE_THEMES.has(t)) ?? 'tactical';
    const fallbackName = `${entry.canonicalName} — ${themePrimary} trap`;
    const shortWhyBad = lab?.shortWhyBad?.trim();
    const shortWhyPunish = lab?.shortWhyPunish?.trim();
    return {
      name: (lab?.name?.trim()) || fallbackName,
      setupFen: l.setupFen,
      // Keep the canonical PGN as setupMoves for context display
      // (the runtime ignores it when setupFen is set, but stage
      // metadata + canonical-pinning stay coherent).
      setupMoves: entry.moves,
      inaccuracy: l.inaccuracy,
      whyBad: (lab?.whyBad?.trim()) || `${l.inaccuracy} drops the thread of the opening — the position now has a tactical hole.`,
      ...(shortWhyBad ? { shortWhyBad } : {}),
      punishment: l.punishment,
      whyPunish: (lab?.whyPunish?.trim()) || `${l.punishment} exploits the resulting weakness; a classic ${themePrimary} motif.`,
      ...(shortWhyPunish ? { shortWhyPunish } : {}),
      distractors: l.distractors.map((d, j) => ({
        san: d.san,
        label: (lab?.distractors?.[j]?.label?.trim()) || `${d.san} — alternative`,
        explanation:
          (lab?.distractors?.[j]?.explanation?.trim()) ||
          `${d.san} is legal but doesn't capitalize on the inaccuracy as sharply as ${l.punishment}.`,
      })),
      followup: l.followup.map((f, j) => {
        const shortIdea = lab?.shortFollowupIdeas?.[j]?.trim();
        return {
          san: f.san,
          idea: (lab?.followupIdeas?.[j]?.trim()) || `${f.san} — continues the winning sequence.`,
          ...(shortIdea ? { shortIdea } : {}),
        };
      }),
    } satisfies PunishLesson;
  });
}

/** Parse a stage array from raw LLM output. Mirrors the recovery
 *  pipeline used for tree parses (parseGeneratedTree): markdown
 *  fences, line comments, trailing commas, then on failure a second
 *  attempt with preprocessForParse (smart quotes, control chars,
 *  unquoted object keys). Production audit (build 9dedf2a): stage
 *  gen was failing silently with the same iOS Safari parse errors
 *  the tree gen had recovery for, but parseStageArray bypassed it. */
function parseStageArray(raw: string): unknown[] | null {
  let text = raw.trim();
  text = text.replace(/^```(?:json)?\s*/, '').replace(/\s*```\s*$/, '');
  const firstBracket = text.indexOf('[');
  const lastBracket = text.lastIndexOf(']');
  if (firstBracket < 0 || lastBracket < firstBracket) return null;
  let jsonText = text.slice(firstBracket, lastBracket + 1);
  jsonText = jsonText.replace(/^\s*\/\/[^\n]*$/gm, '');
  jsonText = jsonText.replace(/,(\s*[}\]])/g, '$1');
  function tryParse(t: string): unknown[] | null {
    try {
      const parsed = JSON.parse(t) as unknown;
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  const first = tryParse(jsonText);
  if (first !== null) return first;
  const preprocessed = preprocessForParse(jsonText);
  if (preprocessed !== jsonText) {
    const second = tryParse(preprocessed);
    if (second !== null) return second;
  }
  return null;
}

/** Generate one stage's data via a focused LLM call. Optional
 *  retryContext lets the caller wrap with a retry that feeds back
 *  the prior failure (e.g. "0 lessons survived per-entry repair"). */
async function generateOneStage(
  openingName: string,
  stage: OptionalStage,
  retryContext?: string,
): Promise<{ ok: boolean; data?: unknown[]; reason?: string }> {
  // DB-narration path for drill + findMove. Code provides legal
  // moves from the Lichess DB; LLM only labels them. Eliminates
  // the "illegal SAN" repair class for these stages entirely.
  // A stage with moves is DB-only — there is no model fallback (G3). Only
  // `concepts` (prose, no moves) reaches the model below.
  if (!retryContext && stage === 'drill') {
    try {
      const drillData = await generateDrillFromDb(openingName);
      if (drillData && drillData.length >= 2) {
        void logAppAudit({
          kind: 'coach-surface-migrated',
          category: 'subsystem',
          source: 'openingGenerator.generateOneStage',
          summary: `drill via DB-narration path for "${openingName}" — ${drillData.length} lines`,
        });
        return { ok: true, data: drillData };
      }
    } catch (err) {
      void logAppAudit({
        kind: 'llm-error',
        category: 'subsystem',
        source: 'openingGenerator.generateOneStage',
        summary: `drill DB path failed for "${openingName}" — falling back to free-form LLM gen`,
        details: err instanceof Error ? err.message : String(err),
      });
    }
  }
  if (!retryContext && stage === 'findMove') {
    try {
      const findMoveData = await generateFindMoveFromDb(openingName);
      if (findMoveData && findMoveData.length >= 2) {
        void logAppAudit({
          kind: 'coach-surface-migrated',
          category: 'subsystem',
          source: 'openingGenerator.generateOneStage',
          summary: `findMove via DB-narration path for "${openingName}" — ${findMoveData.length} questions`,
        });
        return { ok: true, data: findMoveData };
      }
    } catch (err) {
      void logAppAudit({
        kind: 'llm-error',
        category: 'subsystem',
        source: 'openingGenerator.generateOneStage',
        summary: `findMove DB path failed for "${openingName}" — falling back to free-form LLM gen`,
        details: err instanceof Error ? err.message : String(err),
      });
    }
  }
  if (!retryContext && stage === 'punish') {
    // The punish stage is the Lichess puzzle DB's. The curated gems are part
    // of the OPENING the student buys and are never taught on the free coach
    // (David 2026-10-29).
    try {
      const punishData = await generatePunishFromDb(openingName);
      if (punishData && punishData.length >= 2) {
        void logAppAudit({
          kind: 'coach-surface-migrated',
          category: 'subsystem',
          source: 'openingGenerator.generateOneStage',
          summary: `punish via Lichess-puzzle-DB path for "${openingName}" — ${punishData.length} lessons (real opening-tagged tactical puzzles)`,
        });
        return { ok: true, data: punishData };
      }
    } catch (err) {
      void logAppAudit({
        kind: 'llm-error',
        category: 'subsystem',
        source: 'openingGenerator.generateOneStage',
        summary: `punish DB path failed for "${openingName}" — falling back to free-form LLM gen`,
        details: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Stages that carry MOVES come from the database or nowhere (G3). The model
  // used to be the fallback here and wrote whole drill / find-the-move / punish
  // lines itself, SANs included, when the DB had too little. Empty beats
  // invented: the stage stays hidden. Only `concepts` (prose, no moves) still
  // reaches the model below.
  if (stage !== 'concepts') {
    return { ok: false, reason: `no database material for ${stage} — moves never come from the model (G3)` };
  }

  const systemPrompt = buildConceptsStagePrompt(openingName);
  const userMessage = retryContext
    ? `Generate the ${stage} array for the opening: ${openingName}.\n\nYour previous attempt failed:\n${retryContext}\n\nProduce a new attempt that addresses the failures above. Keep moves SIMPLE and conservative — verify each SAN is legal from its parent position. Output JSON only.`
    : `Generate the ${stage} array for the opening: ${openingName}.`;
  let raw: string;
  try {
    raw = await getCoachChatResponse(
      [{ role: 'user', content: userMessage }],
      systemPrompt,
      undefined,
      'chat_response',
      // 4096 tokens per stage is plenty — focused content fits
      // easily and keeps cost down compared to the full 16K main call.
      // No forceProvider: the Anthropic key was removed 2026-06-25, so a
      // pinned 'anthropic' resolved to a null config and every stage gen
      // failed with "provider unreachable" — let the spine pick DeepSeek.
      4096,
    );
  } catch (err) {
    return { ok: false, reason: `LLM call failed: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (raw.startsWith('⚠️')) {
    void logAppAudit({
      kind: 'llm-error',
      category: 'subsystem',
      source: 'openingGenerator.generateOneStage',
      summary: `LLM provider error for "${openingName}" / ${stage}${retryContext ? ' (retry)' : ''}`,
      details: raw.slice(0, 500),
    });
    return { ok: false, reason: raw };
  }
  const data = parseStageArray(raw);
  if (!data) {
    void logAppAudit({
      kind: 'llm-error',
      category: 'subsystem',
      source: 'openingGenerator.generateOneStage',
      summary: `stage JSON parse failed for "${openingName}" / ${stage}${retryContext ? ' (retry)' : ''}`,
      details: `raw response (first 1500 chars): ${raw.slice(0, 1500)}`,
    });
    return { ok: false, reason: 'failed to parse stage JSON' };
  }
  return { ok: true, data };
}

/** Merge a freshly-generated stage into the cached tree. Atomic via
 *  Dexie's transaction. If another stage's merge happens concurrently,
 *  Dexie serializes them — last write wins on a per-field basis but
 *  since each call writes a DIFFERENT field, no conflict. */
async function mergeStageIntoCache(
  openingName: string,
  stage: OptionalStage,
  data: unknown[],
): Promise<{ merged: boolean; keptCount: number; reason?: string }> {
  try {
    const normalized = normalizeOpeningName(openingName);
    const cached = await db.cachedOpenings.get(normalized);
    if (!cached) return { merged: false, keptCount: 0, reason: 'no cached opening to merge into' };
    // Strip PGN annotation marks from any SAN strings in the stage
    // payload BEFORE validation. Production audit (build 23c484d)
    // caught Pirc punish failing on inaccuracy="g4?" / "Bg5?" /
    // "f4?" — chess.js rejected the bare `?`. Mutating cleans both
    // the validation pass and the cached runtime data.
    normalizeStageSans(stage, data);
    // Per-entry repair: drop bad individual entries instead of
    // failing the whole stage. Production audit (build 23c484d)
    // showed Pirc punish discarded wholesale on 6 errors when really
    // only 2-3 lessons were broken — losing the salvageable ones too.
    let repairedData: unknown[] = data;
    let repairReport: StageRepairReport | null = null;
    if (stage === 'concepts') {
      const r = repairConceptsStage(data as ConceptCheckQuestion[]);
      repairedData = r.kept;
      repairReport = r.report;
    } else if (stage === 'findMove') {
      const r = repairFindMoveStage(data as FindMoveQuestion[]);
      repairedData = r.kept;
      repairReport = r.report;
    } else if (stage === 'drill') {
      const r = repairDrillStage(data as DrillLine[]);
      repairedData = r.kept;
      repairReport = r.report;
    } else if (stage === 'punish') {
      // Pin punish lessons to the canonical opening: drop any whose
      // setupMoves diverge from the canonical PGN prefix. Production
      // audit (build 1304700): the LLM emitted Dragon punish lessons
      // (5...g6) under the Najdorf banner (5...a6) — same family,
      // different sub-variation, traps would never overlap with the
      // walkthrough spine. The stage-gen prompt now warns against
      // this, but we belt-and-suspenders here too in case the LLM
      // drifts anyway.
      const canonicalEntry = resolveOpeningEntry(openingName);
      const canonicalPlies = canonicalEntry?.moves ?? [];
      const onCanonical = (data as PunishLesson[]).filter((lesson) => {
        if (canonicalPlies.length === 0) return true; // can't enforce
        // Puzzle-DB-derived lessons (setupFen present) are already
        // pinned to the opening by the Lichess openingTags filter
        // upstream — no need to enforce setupMoves equality. The
        // setupMoves field on these lessons is the canonical PGN
        // for context display only; the actual board position comes
        // from the puzzle FEN.
        if (lesson.setupFen) return true;
        const setup = lesson.setupMoves ?? [];
        // Setup must be at LEAST canonical-length and start with the
        // canonical prefix verbatim (after stripping annotation marks).
        if (setup.length < canonicalPlies.length) return false;
        for (let k = 0; k < canonicalPlies.length; k += 1) {
          if (
            stripSanAnnotations(setup[k]) !==
            stripSanAnnotations(canonicalPlies[k])
          ) {
            return false;
          }
        }
        return true;
      });
      const droppedOffCanonical = data.length - onCanonical.length;
      const r = repairPunishStage(onCanonical);
      repairedData = r.kept;
      repairReport = r.report;
      if (droppedOffCanonical > 0) {
        repairReport.dropped += droppedOffCanonical;
        repairReport.notes.unshift(
          `punish: dropped ${droppedOffCanonical} lesson(s) whose setupMoves diverged from "${openingName}" canonical PGN`,
        );
      }
    }
    if (repairReport && (repairReport.dropped > 0 || repairReport.fixed > 0)) {
      void logAppAudit({
        kind: 'coach-surface-migrated',
        category: 'subsystem',
        source: 'openingGenerator.mergeStageIntoCache',
        summary: `repaired ${stage} for "${openingName}" — ${repairReport.fixed} fixed, ${repairReport.dropped} dropped (${repairedData.length} kept)`,
        details: repairReport.notes.slice(0, 8).join('\n'),
      });
    }
    if (repairedData.length === 0) {
      const reason = repairReport
        ? `all ${stage} entries dropped during per-entry repair: ${repairReport.notes.slice(0, 4).join('; ')}`
        : `0 ${stage} entries after repair`;
      void logAppAudit({
        kind: 'llm-error',
        category: 'subsystem',
        source: 'openingGenerator.mergeStageIntoCache',
        summary: `no salvageable ${stage} entries for "${openingName}" after repair`,
      });
      return { merged: false, keptCount: 0, reason };
    }
    const updatedTree: WalkthroughTree = {
      ...cached.tree,
      [stage]: repairedData,
    };
    // Re-validate the merged tree to catch corruption.
    const issues = validateMoveLegality(updatedTree);
    const errors = issues.filter((i) => i.severity === 'error' && i.path[0] === stage);
    if (errors.length > 0) {
      void logAppAudit({
        kind: 'llm-error',
        category: 'subsystem',
        source: 'openingGenerator.mergeStageIntoCache',
        summary: `discarded background-generated ${stage} for "${openingName}" — ${errors.length} legality errors`,
        // Production audit (build 3965c09) showed N-error counts but
        // no SAN detail, so we couldn't tell which moves were illegal
        // or where the LLM was confused. Capture the full issue list
        // (capped) so the next audit triage has the SAN + FEN context.
        details: formatIssues(errors).slice(0, 2500),
      });
      return {
        merged: false,
        keptCount: 0,
        reason: `${errors.length} validation errors after repair: ${formatIssues(errors).slice(0, 800)}`,
      };
    }
    await db.cachedOpenings.put({
      ...cached,
      tree: updatedTree,
      generatedAt: cached.generatedAt, // preserve original timestamp
    });
    void logAppAudit({
      kind: 'coach-surface-migrated',
      category: 'subsystem',
      source: 'openingGenerator.mergeStageIntoCache',
      summary: `merged ${stage} (${repairedData.length} entries) into cached "${openingName}"`,
    });
    return { merged: true, keptCount: repairedData.length };
  } catch (err) {
    void logAppAudit({
      kind: 'dexie-error',
      category: 'subsystem',
      source: 'openingGenerator.mergeStageIntoCache',
      summary: `failed to merge ${stage} for "${openingName}"`,
      details: err instanceof Error ? err.message : String(err),
    });
    return {
      merged: false,
      keptCount: 0,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Determine which optional stages are missing from a tree (for
 *  background-fill targeting). Empty arrays count as missing — we
 *  want SOMETHING for each stage, not a hollow shell. */
export function getMissingStages(tree: WalkthroughTree): OptionalStage[] {
  // MISSING means "the student cannot be shown this stage", NOT "the array is
  // empty" (David 2026-08-04 — the "teach me the traps in X just keeps
  // loading" bug). A tree from a legacy Dexie row or the shared Supabase cache
  // never re-ran `repair*Stage`, so it can carry a NON-EMPTY punish array in
  // which every lesson is unstartable — missing `distractors`, or an illegal
  // inaccuracy/punishment. Under the old length test that stage counted as
  // present, so nothing regenerated it, while the stage menu's own validity
  // test refused to enter it. The jump parked forever and the student watched
  // a spinner. Both sides now ask `stageArrayHasUsableEntry`, so a stage that
  // cannot be entered is a stage that gets rebuilt.
  const missing: OptionalStage[] = [];
  for (const stage of ['concepts', 'findMove', 'drill', 'punish'] as const) {
    if (!stageArrayHasUsableEntry(stage, tree[stage])) missing.push(stage);
  }
  return missing;
}

/** Fire-and-forget background generation for missing stages. Called
 *  AFTER the main tree is generated and cached. The 4 stages run in
 *  parallel; each successful one merges into the cached tree as it
 *  completes. Failures are silent — the user gets whatever finishes
 *  by the time they reach the stage menu. Idempotent: calling again
 *  for stages already present is a no-op (the `missing` filter
 *  excludes them). */
export async function generateMissingStagesInBackground(
  openingName: string,
  tree: WalkthroughTree,
  onStageMerged?: (stage: 'concepts' | 'findMove' | 'drill' | 'punish') => void,
  /** Fired when a stage has EXHAUSTED its attempts and still has nothing the
   *  student could be shown. The caller may be parked on a pending jump into
   *  that stage; without this it waits forever for a merge that will never
   *  come (David 2026-08-04). Silence beats a spinner — tell the surface so it
   *  can say so honestly and let the student do something else. */
  onStageUnavailable?: (stage: 'concepts' | 'findMove' | 'drill' | 'punish') => void,
): Promise<void> {
  const missing = getMissingStages(tree);
  if (missing.length === 0) return;
  void logAppAudit({
    kind: 'coach-surface-migrated',
    category: 'subsystem',
    source: 'openingGenerator.generateMissingStagesInBackground',
    summary: `kicking off ${missing.length} background stage gens for "${openingName}": ${missing.join(', ')}`,
  });
  // Promise.all runs them in parallel. We swallow the result —
  // individual failures don't block other stages.
  await Promise.all(
    missing.map(async (stage) => {
      const giveUp = (): void => {
        try { onStageUnavailable?.(stage); } catch { /* swallow */ }
      };
      const first = await generateOneStage(openingName, stage);
      if (!first.ok || !first.data) {
        void logAppAudit({
          kind: 'llm-error',
          category: 'subsystem',
          source: 'openingGenerator.generateMissingStagesInBackground',
          summary: `background stage gen failed for "${openingName}" / ${stage}: ${first.reason ?? 'unknown'}`,
        });
        giveUp();
        return;
      }
      const merge = await mergeStageIntoCache(tree.cacheKey ?? openingName, stage, first.data);
      if (merge.merged) {
        // Notify caller — the walkthrough is likely already running
        // and needs to refresh its in-memory tree so newly-arrived
        // punish lessons / drill lines / quiz questions become
        // available for trap-prompt and stage menus. Production audit
        // (build bc1eb69): "I never saw the punish lines" — root
        // cause was that the walkthrough's tree was a snapshot at
        // start() time, never updated when stages merged later.
        try { onStageMerged?.(stage); } catch { /* swallow */ }
        return;
      }
      // First attempt produced data but everything got dropped during
      // per-entry repair (e.g. all 5 punish lessons had illegal
      // setupMoves / inaccuracy / punishment). Try ONE more time with
      // the failure context fed back so the LLM can produce a simpler,
      // more conservative attempt. Production goal: punish stage
      // surfaces reliably for any opening, not just easy ones.
      void logAppAudit({
        kind: 'coach-surface-migrated',
        category: 'subsystem',
        source: 'openingGenerator.generateMissingStagesInBackground',
        summary: `retrying ${stage} for "${openingName}" — first attempt yielded 0 kept entries`,
      });
      const retry = await generateOneStage(openingName, stage, merge.reason);
      if (!retry.ok || !retry.data) {
        void logAppAudit({
          kind: 'llm-error',
          category: 'subsystem',
          source: 'openingGenerator.generateMissingStagesInBackground',
          summary: `background stage gen retry failed for "${openingName}" / ${stage}: ${retry.reason ?? 'unknown'}`,
        });
        giveUp();
        return;
      }
      const retryMerge = await mergeStageIntoCache(tree.cacheKey ?? openingName, stage, retry.data);
      if (!retryMerge.merged) {
        void logAppAudit({
          kind: 'llm-error',
          category: 'subsystem',
          source: 'openingGenerator.generateMissingStagesInBackground',
          summary: `${stage} retry merge failed for "${openingName}": ${retryMerge.reason ?? 'unknown'}`,
        });
        giveUp();
      } else {
        try { onStageMerged?.(stage); } catch { /* swallow */ }
      }
    }),
  );
}
