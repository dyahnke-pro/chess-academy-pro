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
import { isProof } from '../services/proof';
// @ts-expect-error — plain .mjs audit helper, no types.
import { isWhy } from '../../scripts/audit-lib/why-count.mjs';

/** Every masterclass main line, so no producer is outside the measurement. */
const LINES = [
  'ruy-lopez', 'italian-game', 'scotch-game', 'vienna-game', 'kings-gambit', 'four-knights-game',
  'caro-kann', 'french-defence', 'scandinavian-defence', 'alekhine-defence', 'pirc-defence', 'sicilian-dragon',
  'nimzo-indian', 'dutch-defence', 'benko-gambit', 'glek-system',
];

/** The ceiling. Shrink-only: lower it when you clear a producer, never raise
 *  it to make a run pass. */
const BARE_MAX = 0;
/** Non-vacuous: the walk really did run the pool. */
const FACTS_MIN = 2500;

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
          if (isProof(f.proof) || isWhy(f.text)) continue;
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
});
