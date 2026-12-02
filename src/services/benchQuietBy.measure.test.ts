// STEP 1 OF THE WEIGHTING PLAN (David 2026-12-02: "I want you to weight the
// computers that speak his ideas so they fire and get spoken").
//
// Before any weight moves, this answers WHY each silent computer is silent on
// his own game's boards, because the lever differs per mechanism and a weight
// only fixes one of them:
//   never-reached  → no call site. A weight is a no-op; it needs a WIRE.
//   below-bar      → the floor swept it. A WEIGHT is exactly right.
//   subsumed       → a better statement of the same claim won. A weight only
//                    swaps which duplicate wins; fix the duplicate instead
//                    (G4.5.1: tighten subsumption, never move the bar).
//   said-already   → the say-once pass. A slot/key question, not a weight.
//   proven         → this student's record silenced it. Correct, leave it.
//
// Reads the decider's own per-fact record (`emitEverything`, computer + said +
// why), so nothing here is a second opinion about what the door did.
//
// 🚨 SCOPE — THIS MEASURES THE LIVE DOOR ONLY (`computePositionFacts`), which
// is Learn's and chat's path. It does NOT measure Review's: Review reaches its
// facts through `computeMoveFacets` and SPEAKS them through
// `buildReviewSegments`, two different functions, and a probe pointed here
// reports every fact said while Review says none of them. The first run of
// this file did exactly that — 9 computers, all said, no mechanism at all —
// and the number was meaningless. Measured 2026-12-02: on the live door
// nothing on his 25 boards was silenced by the floor, by subsumption or by
// say-once, so a WEIGHT has nothing to fix on this path. Review's door needs
// its own probe through the bench's harness.
//
//   BENCH_QUIETBY=1 npx vitest run src/services/benchQuietBy.measure.test.ts
// Needs the game + reads from the benchmark:
//   audit-reports/bench/danya-bFLEuc7G7YA-game.json
//   audit-reports/.fixtures/bench-danya-game/reads-0.jsonl
// Writes audit-reports/bench/quietby.json and prints the split.
import { it, expect } from 'vitest';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { onEverything } from './everythingEvents';
import { computePositionFacts } from './positionFacts';
import { analysisOf, type EngineRead } from '../test/replayGame';

const GAME = 'audit-reports/bench/danya-bFLEuc7G7YA-game.json';
const READS = 'audit-reports/.fixtures/bench-danya-game/reads-0.jsonl';
const RUN = process.env.BENCH_QUIETBY === '1' && existsSync(GAME) && existsSync(READS);

interface Ply { ply: number; fenBefore: string; san: string; side: 'w' | 'b' }

it.runIf(RUN)('the LIVE door: why each computer is silent on his game, per mechanism', async () => {
  const game = JSON.parse(readFileSync(GAME, 'utf8')) as { plies: Ply[] };
  // Each line is { id, before: EngineRead[], after: EngineRead[] }.
  const reads = new Map<number, EngineRead[]>();
  for (const l of readFileSync(READS, 'utf8').trim().split('\n')) {
    const r = JSON.parse(l) as { id: string; before?: EngineRead[] };
    if (r.before?.length) reads.set(Number(r.id.split('-').pop()), r.before);
  }

  // computer -> mechanism -> count, and computer -> boards it was offered on
  const why = new Map<string, Map<string, number>>();
  const offered = new Map<string, number>();
  const said = new Map<string, number>();
  const sample = new Map<string, string>();

  const off = onEverything((row) => {
    for (const ln of row.lines) {
      const c = ln.computer ?? '(unknown)';
      offered.set(c, (offered.get(c) ?? 0) + 1);
      if (ln.said) { said.set(c, (said.get(c) ?? 0) + 1); continue; }
      const m = why.get(c) ?? new Map<string, number>();
      const key = (ln.why ?? 'unknown').split(' by "')[0];
      m.set(key, (m.get(key) ?? 0) + 1);
      why.set(c, m);
      if (!sample.has(`${c}|${key}`)) sample.set(`${c}|${key}`, ln.text.slice(0, 120));
    }
  });

  try {
    for (const p of game.plies) {
      const read = reads.get(p.ply);
      if (!read) continue;
      const analysis = analysisOf(read);
      // The review walk's posture: every ply is a beat, importance ranks it.
      await computePositionFacts({
        theory: true, namesPlayedMove: true, boardComputers: 'surface', posture: 'walk',
        fen: p.fenBefore, moverColor: p.side, studentColor: 'b', analysis,
      });
    }
  } finally { off(); }

  const rows = [...offered.entries()].map(([c, n]) => ({
    computer: c, offered: n, said: said.get(c) ?? 0,
    why: Object.fromEntries(why.get(c) ?? []),
  })).sort((a, b) => (b.offered - b.said) - (a.offered - a.said));

  mkdirSync('audit-reports/bench', { recursive: true });
  writeFileSync('audit-reports/bench/quietby.json', JSON.stringify({ rows, sample: Object.fromEntries(sample) }, null, 1));

  const tally = new Map<string, number>();
  for (const r of rows) for (const [k, n] of Object.entries(r.why)) tally.set(k, (tally.get(k) ?? 0) + n);
  console.log(`\nquietBy on his game — ${rows.length} computers offered a fact\n`);
  console.log('mechanism totals:', [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · '));
  console.log('\ncomputer | offered | said | why');
  for (const r of rows.slice(0, 30)) {
    console.log(`${r.computer} | ${r.offered} | ${r.said} | ${Object.entries(r.why).map(([k, n]) => `${k}:${n}`).join(' ') || '—'}`);
  }
  expect(rows.length).toBeGreaterThan(0);
});
