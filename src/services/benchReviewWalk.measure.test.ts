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

const GAME = 'audit-reports/bench/danya-bFLEuc7G7YA-game.json';
const READS = 'audit-reports/.fixtures/bench-danya-game/reads-0.jsonl';
const RUN = process.env.BENCH_REVIEW_WALK === '1' && existsSync(GAME) && existsSync(READS);

interface Ply { ply: number; fenBefore: string; san: string; side: 'w' | 'b' }

it.runIf(RUN)('the review walk, ply by ply, on his game', () => {
  const game = JSON.parse(readFileSync(GAME, 'utf8')) as { plies: Ply[] };
  const before = new Map<number, EngineRead[]>();
  for (const l of readFileSync(READS, 'utf8').trim().split('\n')) {
    const r = JSON.parse(l) as { id: string; before?: EngineRead[]; after?: EngineRead[] };
    if (r.before?.length) before.set(Number(r.id.split('-').pop()), r.before);
  }

  const board = new Chess();
  const inputs: ReviewMoveInput[] = game.plies.map((p) => {
    const mv = board.move(p.san);
    const rd = before.get(p.ply);
    const top = rd?.[0];
    return {
      ply: p.ply, san: mv.san, isCoachMove: false, classification: null,
      evaluation: top ? evalOf(top) : null,
      preMoveEval: top ? evalOf(top) : null,
      bestMove: top?.uci ?? null,
      fenAfter: board.fen(),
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
