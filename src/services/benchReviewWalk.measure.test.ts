// THE REAL REVIEW WALK ON HIS GAME, ply by ply (David 2026-12-02: "Go").
//
// 🔴 WHAT IT FOUND, and it reverses the bench's reading. The REACH table said
// five computers reach Review on every board and are spoken on none
// (`describeStructure` 25/0, `assessPositionalEdge` 23/0, `planRace` 14/0,
// `boardDelta` 11/0, `principleLine` 8/0). The real walk says ALL FIVE, on
// this game: "Their d- and e-pawns hold the centre" (structure), "Taking
// stock as the middlegame begins: you're slightly better…" (the positional
// edge), "It follows a rule worth keeping: open the diagonal for the bishop
// on c8" (the principle), "Your opponent's plan is to push on the queenside"
// (the plan). Review spoke on 32 of 34 plies.
//
// So that column was NOT a silence — it counts a narrower thing than speech
// (a computer's tag surviving into the narration's own tag list), and a
// session read it as "never said" and planned a wire that was not needed.
// The lesson is the repo's own: check what the instrument measures before
// concluding from it. The real defects are in the WRITING and in how much is
// said a turn, which this probe's output is for.
//
// It runs ONE walk over the whole 34-ply game (the real
// `buildReviewSegmentsForTests` → `reviewSegmentSteps`, the path the app uses)
// and prints every spoken line per ply, so the answer is read off the output
// rather than inferred. Every sentence here is also what "proper writing is a
// must" has to be judged on.
//
//   BENCH_REVIEW_WALK=1 npx vitest run src/services/benchReviewWalk.measure.test.ts
// Needs audit-reports/bench/danya-bFLEuc7G7YA-game.json and the cached reads.
// Writes audit-reports/bench/review-walk.json.
import { it, expect } from 'vitest';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { buildReviewSegmentsForTests, type ReviewMoveInput } from './coachFeatureService';
import { evalOf, type EngineRead } from '../test/replayGame';
import { candidateMoves } from './weighedMoves';


/** A legal move's SAN on a board, or null. */

const GAME = 'audit-reports/bench/danya-bFLEuc7G7YA-game.json';
const READS = 'audit-reports/.fixtures/bench-danya-game/reads-0.jsonl';
/** Every legal move's worth at every ply (`scripts/bench/game-all-moves.mjs`). */
const ALL_MOVES = 'audit-reports/.fixtures/bench-danya-game/all-moves.jsonl';
const RUN = process.env.BENCH_REVIEW_WALK === '1' && existsSync(GAME) && existsSync(READS);

interface Ply { ply: number; fenBefore: string; san: string; side: 'w' | 'b' }

it.runIf(RUN)('the review walk, ply by ply, on his game', () => {
  const game = JSON.parse(readFileSync(GAME, 'utf8')) as { plies: Ply[] };
  const before = new Map<number, EngineRead[]>();
  for (const l of readFileSync(READS, 'utf8').trim().split('\n')) {
    const r = JSON.parse(l) as { id: string; before?: EngineRead[]; after?: EngineRead[] };
    if (r.before?.length) before.set(Number(r.id.split('-').pop()), r.before);
  }

  // Latest line per ply wins (the reader is resumable, so a ply can repeat).
  const allMoves = new Map<number, Array<[string, number]>>();
  if (existsSync(ALL_MOVES)) {
    for (const l of readFileSync(ALL_MOVES, 'utf8').trim().split('\n')) {
      const r = JSON.parse(l) as { ply: number; cands: Array<[string, number]> };
      allMoves.set(r.ply, r.cands);
    }
  }

  const board = new Chess();
  const inputs: ReviewMoveInput[] = game.plies.map((p, i) => {
    const mv = board.move(p.san);
    const rd = before.get(p.ply);
    const top = rd?.[0];
    const next = before.get(p.ply + 1);
    // 🔴 THE FIRST RUN OF THIS PROBE FED NO STORED CANDIDATE READS, AND THAT
    // IS WHAT MADE REVIEW LOOK SILENT ON THE REFUTED CHOICES (2026-12-02).
    // `computeMoveFacets` reaches the tries through `teaching.weigh.reads` —
    // `MoveAnnotation.weighed`, which a real review carries because
    // `finishReviewReads` analyses with `weigh: true`. With it null the
    // producer cannot fire, so "Review says 0% of his alternatives" was the
    // harness, not the product.
    //
    // 🔴 AND THE SECOND RUN FED THE ENGINE'S OWN TOP FIVE, WHERE EVERY MOVE IS
    // ALREADY GOOD. That is not what the field holds: `weighedReads` reads one
    // candidate per move the HUMAN MODEL says a player at this rating weighs
    // (`candidateMoves`), which is how the tempting-but-bad move gets an eval
    // at all. With the top five, the conversion habit found nothing to warn
    // against on the very board where he himself was tempted by a thematic
    // rook move. So the candidates come from the human model and their evals
    // from an all-legal-moves read (`scripts/bench/game-all-moves.mjs`).
    const all = allMoves.get(p.ply);
    // `candidateMoves` takes every legal move's score from the MOVER's view
    // (`humanMove.ScoredMove`, {uci, cp}) — which is what the all-moves read
    // stores. NB two exported types are named `ScoredMove` in this repo, with
    // different shapes: this one and `criticalityScan`'s {uci, san, moverCp}.
    const scored = (all ?? []).map(([uci, cp]) => ({ uci, cp }));
    const weighed = scored.length > 0
      ? {
        depth: 14,
        reads: candidateMoves(p.fenBefore, 1500, { played: p.san, scored })
          .flatMap((c) => {
            const cp = scored.find((s) => s.uci === c.uci)?.cp;
            // White's view, as the stored field is (`StoredWeighReads`).
            return cp === undefined ? [] : [{ moves: [c.uci], evaluation: p.side === 'w' ? cp : -cp, mate: null }];
          }),
      }
      : undefined;
    return {
      ply: p.ply, san: mv.san, isCoachMove: false, classification: null,
      // 🔴 THE FIFTH INSTRUMENT GAP (2026-12-02): both of these were the SAME
      // read — the board BEFORE the move — so every eval-derived fact in the
      // walk saw a swing of exactly zero. The standing's band could never
      // change (`statusBand` returns '' when it does not), the eval-swing
      // facet could never fire, and "Review never says the standing" read as
      // a product gap. `evaluation` is the board AFTER the move, which is the
      // NEXT ply's own read; `preMoveEval` is this ply's.
      evaluation: next?.[0] ? evalOf(next[0]) : (top ? evalOf(top) : null),
      preMoveEval: top ? evalOf(top) : null,
      bestMove: top?.uci ?? null,
      bestMoveEval: top ? evalOf(top) : undefined,
      // The engine's lines after the best move and after the move played, so
      // the line step and the punishment have something to play out.
      // 🔴 AND THE THIRD INSTRUMENT GAP: no SECOND READ, so `lineTrust` could
      // only ever name a line two moves deep and Review never played one out
      // to its point ("Review says 20% of his lines"). A record analysed since
      // 2026-10-28 carries `earlierBest`/`earlierPlayed` — each line's own
      // search two depths shallower — and the bench reads keep exactly that,
      // so they are handed over too.
      pv: {
        afterBest: (top?.pv ?? []).slice(1),
        afterPlayed: next ? (next[0]?.pv ?? []) : [],
        depth: 14,
        ...(top?.earlier?.length ? { earlierBest: top.earlier } : {}),
        ...(next?.[0]?.earlier?.length ? { earlierPlayed: next[0].earlier } : {}),
      },
      ...(weighed ? { weighed } : {}),
      fenAfter: board.fen(),
      ...(i === 0 ? { fenBefore: p.fenBefore } : {}),
    };
  });

  // Black is the student; the walk's own rating default.
  const segs = buildReviewSegmentsForTests(inputs, 'black', null, true, 1500);
  const out = segs.map((s) => ({
    ply: s.ply,
    san: game.plies[(s.ply ?? 1) - 1]?.san ?? '?',
    narration: s.narration ?? null,
  }));
  mkdirSync('audit-reports/bench', { recursive: true });
  writeFileSync('audit-reports/bench/review-walk.json', JSON.stringify(out, null, 1));

  const spoke = out.filter((o) => o.narration && o.narration.trim());
  console.log(`\nREVIEW WALK — ${out.length} plies, ${spoke.length} spoke\n`);
  for (const o of out) {
    const n = o.narration?.trim();
    console.log(`${o.ply}. ${o.san}  ${n ? `→ ${n}` : '— silent'}`);
  }
  expect(out.length).toBeGreaterThan(0);
}, 120_000);
