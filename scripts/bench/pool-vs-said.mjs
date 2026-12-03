#!/usr/bin/env node
/**
 * pool-vs-said — IS IT THE WIRE OR THE DECIDER? read off a bench dump.
 *
 * David 2026-12-03: "I want you to get the wiring to 100% no more computers we
 * have that never get said" → "We also need to make sure the decider chooses to
 * speak his ideas."
 *
 * Those are two different defects and a single coverage percentage cannot tell
 * them apart. Per idea Danya states, there are three states and each has its own
 * owner:
 *
 *   1. NOT POOLED  — no fact on Review's turn carries that idea at all.
 *                    Owner: the WIRE (computer-reach.mjs names the 104
 *                    computers Review never reaches).
 *   2. POOLED, HELD — a fact carried it and the composer dropped it.
 *                    Owner: the DECIDER (stakes, kind weights, the floor,
 *                    say-once). The hold reason says which.
 *   3. SPOKEN      — kept, and in the sentence.
 *
 * Today state 2 is small, but the pool is ~10 facts a turn. Wiring computers in
 * doubles it and moves the gate to the decider, whose ranking is computed stakes
 * plus kind weights — NOT "most like his teaching". His sharpest ideas are often
 * the lowest-stakes fact on the board, so this split has to be read after every
 * wire, never assumed to stay where it is.
 *
 * Reads the dumps `DANYA_BENCH_DUMP` writes (facts[] with their ideas,
 * composer.kept / composer.held with hold reasons, danya[] his ideas). No engine,
 * no bench run: it is a reader, so it costs a second and can be run on every
 * dump that exists.
 *
 *   node scripts/bench/pool-vs-said.mjs audit-reports/danya-bench/dump-rg-*.jsonl
 */
import { readFileSync } from 'node:fs';

/** The bench's own matcher (danyaBench.measure.test.ts `covers`): a TARGETED
 *  kind must also share a square, so "attack" on another piece is not a hit. */
const TARGETED = new Set(['break', 'attack', 'defend', 'pin', 'fork', 'skewer', 'discovered',
  'capture', 'prevent', 'outpost', 'file', 'diagonal', 'weakness']);
const covers = (pool, d) => pool.some((c) => c.kind === d.kind
  && (!TARGETED.has(d.kind) || d.squares.some((s) => (c.squares ?? []).includes(s))));

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('usage: pool-vs-said.mjs <dump.jsonl ...>');
  process.exit(2);
}

let notes = 0, ideas = 0, spoken = 0, pooledHeld = 0, notPooled = 0;
const byKind = new Map();      // kind -> {n, spoken, held, absent}
const holdWhy = new Map();     // hold reason -> n (for the ideas it cost)
const sources = new Map();     // pool source -> {pooled, kept}

for (const f of files) {
  for (const line of readFileSync(f, 'utf8').trim().split('\n')) {
    if (!line) continue;
    const o = JSON.parse(line);
    notes++;
    // The pool: every idea any fact on this turn carried.
    const pool = [];
    for (const fact of o.facts ?? []) {
      for (const i of fact.ideas ?? []) pool.push({ ...i, source: fact.source });
      for (const i of fact.alsoIdeas ?? []) pool.push({ ...i, source: fact.source });
    }
    // What was kept. `kept` carries no ideas, so a fact is matched to its pool
    // row by source + text, exactly as the composer identifies it.
    const keptKey = new Set((o.composer?.kept ?? []).map((k) => `${k.source}|${k.text}`));
    const keptPool = [];
    for (const fact of o.facts ?? []) {
      if (!keptKey.has(`${fact.source}|${fact.text}`)) continue;
      for (const i of fact.ideas ?? []) keptPool.push(i);
      for (const i of fact.alsoIdeas ?? []) keptPool.push(i);
    }
    for (const fact of o.facts ?? []) {
      const e = sources.get(fact.source) ?? { pooled: 0, kept: 0 };
      e.pooled++;
      if (keptKey.has(`${fact.source}|${fact.text}`)) e.kept++;
      sources.set(fact.source, e);
    }
    for (const d of o.danya ?? []) {
      ideas++;
      const k = byKind.get(d.kind) ?? { n: 0, spoken: 0, held: 0, absent: 0 };
      k.n++;
      if (covers(keptPool, d)) { spoken++; k.spoken++; }
      else if (covers(pool, d)) {
        pooledHeld++; k.held++;
        // Which mechanism cost it: the hold reason of a held fact carrying it.
        for (const h of o.composer?.held ?? []) {
          const row = (o.facts ?? []).find((x) => x.source === h.source && x.text === h.text);
          const his = [...(row?.ideas ?? []), ...(row?.alsoIdeas ?? [])];
          if (row && covers(his, d)) { holdWhy.set(h.why ?? '?', (holdWhy.get(h.why ?? '?') ?? 0) + 1); break; }
        }
      } else { notPooled++; k.absent++; }
      byKind.set(d.kind, k);
    }
  }
}

const pc = (n) => `${String(n).padStart(4)} ${String(Math.round((100 * n) / (ideas || 1))).padStart(3)}%`;
console.log(`${notes} notes, ${ideas} of his ideas\n`);
console.log(`  3 SPOKEN                  ${pc(spoken)}`);
console.log(`  2 POOLED, HELD  DECIDER   ${pc(pooledHeld)}`);
console.log(`  1 NOT POOLED    WIRE      ${pc(notPooled)}`);
if (pooledHeld > 0) {
  console.log('\nwhat the decider cost, by mechanism:');
  for (const [w, n] of [...holdWhy].sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(4)} ${w}`);
}
console.log('\nhis ideas by kind (spoken / held / not pooled):');
for (const [k, v] of [...byKind].sort((a, b) => b[1].n - a[1].n)) {
  console.log(`  ${k.padEnd(14)} ${String(v.n).padStart(3)}  ${String(v.spoken).padStart(3)} / ${String(v.held).padStart(3)} / ${String(v.absent).padStart(3)}`);
}
console.log('\npool sources (facts pooled → kept):');
for (const [k, v] of [...sources].sort((a, b) => b[1].pooled - a[1].pooled)) {
  console.log(`  ${k.padEnd(18)} ${String(v.pooled).padStart(4)} → ${String(v.kept).padStart(4)}`);
}
