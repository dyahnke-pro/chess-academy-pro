// EVERY SPOKEN FACT CARRIES ITS POINT — a shrink-only ceiling (2026-12-04).
//
// THE RULE IT GUARDS (CLAUDE.md, "EVERY SPOKEN CONCLUSION CARRIES ITS PROOF"):
// a fact the coach says goes out with the reason its computer found — either
// as a separate `Proof`, or stated in the sentence itself. A fact with
// neither is a bare conclusion: true, board-checked, gate-clean, and it
// teaches nothing, because the student cannot tell WHY.
//
// MEASURED, and it is why this gate exists in this shape. Over the 16
// masterclass main lines the move's fact pool produces 3,127 facts; 1,079
// carry no separate proof. Of those the why-counter flagged 464 — and reading
// all 83 distinct sentences, 448 of them DID state their reason and the
// COUNTER had missed the wording. Only two producers were genuinely bare:
// `kingInCentre` (16, now says its file, its square and what the file is for)
// and the plan's outpost lever (60, now says that no pawn can ever challenge
// the square). So this gate holds BOTH halves honest at once: a producer that
// stops saying its point pushes the count up, and so does a counter that
// stops recognising a reason it used to accept.
//
// It is NOT a share and NOT a percentage: a count, and it only falls. Raising
// the ceiling is never the fix — the fix is at the producer that went bare
// (and the per-computer table this prints names it).
//
// ALL SIXTEEN LINES, not a sample. A five-line version of this gate read ZERO
// while 45 bare facts sat on the other eleven — a ceiling that cannot see the
// producers outside its sample is a false green, and this repo has paid for
// that shape before. It costs ~150s, which is the company it keeps
// (humanSquares.gate is 341s).
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { getLessonScript } from '../data/lessons';
import { moveThoughtFacts } from '../services/moveThoughtFacts';
import { captureContextsAlong } from '../services/pvPlayback';
import { isProof, type FactProof } from '../services/proof';
import { reviewSegments, type ReplayGame } from './replayGame';
import { readFileSync } from 'node:fs';
// @ts-expect-error — plain .mjs audit helper, no types.
import { isWhy } from '../../scripts/audit-lib/why-count.mjs';

/** Every masterclass main line, so no producer is outside the measurement. */
const LINES = [
  'ruy-lopez', 'italian-game', 'scotch-game', 'vienna-game', 'kings-gambit', 'four-knights-game',
  'caro-kann', 'french-defence', 'scandinavian-defence', 'alekhine-defence', 'pirc-defence', 'sicilian-dragon',
  'nimzo-indian', 'dutch-defence', 'benko-gambit', 'glek-system',
];

/** 🔒 WHICH DECLARED REASONS MEAN "NOTHING TO PROVE" — read off the proof
 *  vocabulary as it is written (`NoProofReason`), never a list of this gate's
 *  own:
 *    name     — a fact from the DB (an opening, a structure, what masters play
 *               from here); the database is the authority and there is no
 *               mechanism to state;
 *    method   — a habit or rule to APPLY, not a claim about this board;
 *    withheld — the answer is a question's, deliberately not said yet.
 *  `description` ("what is on the board, with its squares marked") and
 *  `stated` ("the sentence itself states its evidence") BOTH assert something
 *  about this position, so both owe a reason in the words — `stated` says so
 *  outright, and that is exactly what this gate checks. The handover bar
 *  exempts the same species by STEP (`BAR_EXEMPT_STEPS` = name, danger), so
 *  the two read the same idea from the same place. */
const NOTHING_TO_PROVE: ReadonlySet<string> = new Set(['name', 'method', 'withheld']);
const carriesItsPoint = (proof: FactProof | null | undefined, text: string): boolean =>
  isProof(proof) || (!!proof && 'none' in proof && NOTHING_TO_PROVE.has(proof.none)) || isWhy(text);

/** The ceiling. Shrink-only: lower it when you clear a producer, never raise
 *  it to make a run pass. */
const BARE_MAX = 0;
/** Non-vacuous: the walk really did run the pool. */
const FACTS_MIN = 2500;

/** 🔒 AND THE SAME RULE ON REVIEW — ONE COACH (David 2026-12-04: "Make sure it
 *  all ties in together … This is a unified coach structure that happens to
 *  all coach surfaces"). The walk above measures the move's fact pool, which
 *  is the LESSON, CHAT and THINK surfaces (`lessonThought`, `stepThought`).
 *  Review builds its turn through its own facets, so until its kept facts
 *  rode on the segment (`ReviewMoveSegment.keptFacts`, 2026-12-04) this rule
 *  could not reach the surface David cares most about — and it found 57 bare
 *  facts of 162 there on the first look.
 *
 *  What the ceiling still carries, named so it is a decision and not a
 *  silence:
 *    - the STANDING's band ("You've taken the better side of this") and the
 *      opening's master statistic ("in master games from here they often
 *      castle short") — FRAMES on the turn, like the opening's name, whose
 *      why is the rest of the turn. 5 facts. Whether a frame owes its own why
 *      is a behaviour call, not a coding one.
 *    - counter slots the why-reader still misses in forms too varied to list
 *      one at a time ("against your pawn on e4", "the pawn would just be lost
 *      there now", "they hit it once, you guard it twice").
 *
 *  🔴 AND THE SEAM THIS MEASUREMENT FOUND, which is why Review's number is a
 *  ceiling and the lesson pool's is 0: REVIEW'S FACETS DROP THE PRODUCER'S
 *  PROOF DECLARATION. A registry computer answers "why do I carry no separate
 *  proof" as a REQUIRED field (`NO_PROOF.name` / `.method` / `.description` /
 *  `.stated` / `.withheld`), and the lesson pool carries that answer through
 *  to the voice. The review facet is built by its own `fact(computer, tag,
 *  text)` and only some facets get a proof back through `recProof`, so the
 *  declaration is lost: the opening's master statistic declares `name` ("a
 *  fact from the DB, nothing to prove") and still counts here, because what
 *  reaches this gate on that surface is `proof: null`. So on Review this gate
 *  can read only the WORDS, which is strictly weaker than the rule.
 *  Carrying the proof into the facet is the next piece of the unification —
 *  it would let this ceiling drop to the two or three real residues.
 *  Lower it when either falls; never raise it. */
const REVIEW_BARE_MAX = 23;
const REVIEW_KEPT_MIN = 120;

describe('every spoken fact carries its point', () => {
  it('no fact goes out with neither a proof nor a why in its own words', { timeout: 300_000 }, () => {
    let total = 0;
    const bare = new Map<string, { n: number; texts: Set<string> }>();
    for (const id of LINES) {
      const lesson = getLessonScript(id);
      if (!lesson) continue;
      const line = [...lesson.beats].sort((a, b) => b.moves.length - a.moves.length)[0]?.moves ?? [];
      const runs = captureContextsAlong(new Chess().fen(), line);
      const fens: string[] = [new Chess().fen()];
      { const c = new Chess(); for (const s of line) { try { c.move(s); fens.push(c.fen()); } catch { break; } } }
      for (let n = 1; n < fens.length; n++) {
        let facts: ReturnType<typeof moveThoughtFacts> = [];
        try {
          facts = moveThoughtFacts({
            namesPlayedMove: true, poolDepth: true, theory: true, story: true,
            plainThreatsSeen: false, phrases: null, tense: 'past', moveReads: 0 as never,
            fenBefore: fens[n - 1], san: line[n - 1], prev: runs[n - 1],
            moverIsStudent: (n % 2 === 1 ? 'white' : 'black') === lesson.orientation,
            line: null, history: line.slice(0, n - 1),
            theirLast: n >= 2 ? { fenBefore: fens[n - 2], san: line[n - 2] } : null, reads: null, costCp: null,
          } as never);
        } catch { facts = []; }
        for (const f of facts) {
          total++;
          if (carriesItsPoint(f.proof, f.text)) continue;
          const key = (f as { computer?: string }).computer ?? '?';
          const e = bare.get(key) ?? { n: 0, texts: new Set<string>() };
          e.n++; if (e.texts.size < 3) e.texts.add(f.text);
          bare.set(key, e);
        }
      }
    }
    const n = [...bare.values()].reduce((s, e) => s + e.n, 0);
    const table = [...bare.entries()].sort((a, b) => b[1].n - a[1].n)
      .map(([c, e]) => `${c} ×${e.n}: ${[...e.texts].map((t) => `"${t.slice(0, 120)}"`).join(' | ')}`).join('\n  ');
    expect(total, `the pool produced only ${total} facts over ${LINES.length} lines — the walk is not reaching the computers`).toBeGreaterThanOrEqual(FACTS_MIN);
    expect(n, `${n} bare facts against a ceiling of ${BARE_MAX} — fix the producer, never the ceiling:\n  ${table}`).toBeLessThanOrEqual(BARE_MAX);
  });

  it('the review walk says its point too', { timeout: 300_000 }, () => {
    const game = JSON.parse(readFileSync('src/test/fixtures/carlsen-caruana-jYSkjcuG.json', 'utf8')) as ReplayGame & { rating: number };
    const segs = reviewSegments(game, game.rating);
    let kept = 0;
    const bare = new Map<string, { n: number; texts: Set<string> }>();
    for (const s of segs) for (const f of s.keptFacts ?? []) {
      kept++;
      if (carriesItsPoint(f.proof, f.text)) continue;
      const key = f.computer ?? '?';
      const e = bare.get(key) ?? { n: 0, texts: new Set<string>() };
      e.n++; if (e.texts.size < 2) e.texts.add(f.text);
      bare.set(key, e);
    }
    const n = [...bare.values()].reduce((s2, e) => s2 + e.n, 0);
    const table = [...bare.entries()].sort((a, b) => b[1].n - a[1].n)
      .map(([c, e]) => `${c} ×${e.n}: ${[...e.texts].map((t) => `"${t.slice(0, 110)}"`).join(' | ')}`).join('\n  ');
    expect(kept, `the walk kept only ${kept} facts — it is not reaching the computers`).toBeGreaterThanOrEqual(REVIEW_KEPT_MIN);
    expect(n, `${n} bare facts on the review walk against a ceiling of ${REVIEW_BARE_MAX} — fix the producer, never the ceiling:\n  ${table}`).toBeLessThanOrEqual(REVIEW_BARE_MAX);
  });
});
