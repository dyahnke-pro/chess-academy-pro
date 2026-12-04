#!/usr/bin/env node
/**
 * DO WE CALCULATE WHAT HE SAYS, AND DO WE SAY IT (David 2026-12-04: "What
 * percentage is his ideas are calculated correctly but not spoken").
 *
 * The benchmark standard in CLAUDE.md asks two questions per idea he states:
 * is it CALCULATED, and is it SPOKEN. The bench's reports already hold both —
 * `byKind[composer]` is idea-level {danya, covered} per idea kind — but nothing
 * read them against each other, so the gap between the two was never a number.
 *
 * CALCULATED is the UNION over every composer the bench scores: an idea the
 * Review inventory misses but the whole-game pass covers is still one a
 * computer produced. Per kind that union is bounded below by the best single
 * composer, which is what this takes — so the calculated share here is a FLOOR,
 * never flattering.
 *
 * SPOKEN is one composer's own line: `lesson` is what Learn's turn says,
 * `review` the Review walk's line for the move.
 *
 * A gap is a WIRE (built, dropped before the voice); a kind with no coverage
 * anywhere is a BUILD (no computer reaches it). They are different work, and a
 * single coverage percentage hides which one you are looking at.
 *
 *   node scripts/bench/built-vs-said.mjs audit-reports/danya-bench/report-sicilian*.json
 */
import fs from 'node:fs';

const COMPOSERS = ['reviewInventory', 'liveCandidates', 'reviewGame', 'lesson', 'thought', 'review',
  'chatThought', 'chatReason', 'studentMove', 'deliberation', 'moveJob', 'fundamentals', 'boardTeacher', 'moveWhy'];

const files = process.argv.slice(2);
if (!files.length) { console.error('usage: built-vs-said.mjs <report.json ...>'); process.exit(1); }

const den = new Map();                       // idea kind -> his ideas
const cov = new Map(COMPOSERS.map((c) => [c, new Map()]));
let notes = 0;
for (const f of files) {
  const r = JSON.parse(fs.readFileSync(f, 'utf8'));
  notes += r.notes ?? 0;
  for (const [kind, v] of Object.entries(r.byKind?.lesson ?? {})) den.set(kind, (den.get(kind) ?? 0) + v.danya);
  for (const c of COMPOSERS) {
    for (const [kind, v] of Object.entries(r.byKind?.[c] ?? {})) cov.get(c).set(kind, (cov.get(c).get(kind) ?? 0) + v.covered);
  }
}
const kinds = [...den.keys()];
const builtOf = (k) => Math.max(...COMPOSERS.map((c) => cov.get(c).get(k) ?? 0));
const spokenOf = (c, k) => cov.get(c).get(k) ?? 0;
const total = kinds.reduce((n, k) => n + den.get(k), 0);
const built = kinds.reduce((n, k) => n + builtOf(k), 0);
const pc = (n) => `${Math.round((100 * n) / total)}%`;

console.log(`${notes} notes, ${total} of his ideas`);
console.log(`  calculated (union, a floor)  ${built}  ${pc(built)}`);
for (const c of ['lesson', 'review']) {
  const said = kinds.reduce((n, k) => n + spokenOf(c, k), 0);
  console.log(`  spoken by ${c.padEnd(8)}          ${said}  ${pc(said)}   -> built and never said: ${built - said} (${Math.round((100 * (built - said)) / built)}% of what we build)`);
}
console.log('\nWIRE — built, not in the lesson line (worst first):');
for (const k of kinds.sort((a, b) => builtOf(b) - spokenOf('lesson', b) - (builtOf(a) - spokenOf('lesson', a))).slice(0, 12)) {
  console.log(`  ${k.padEnd(12)} built ${String(builtOf(k)).padStart(3)}/${String(den.get(k)).padStart(3)}   said ${String(spokenOf('lesson', k)).padStart(3)}   gap ${builtOf(k) - spokenOf('lesson', k)}`);
}
console.log('\nBUILD — no computer reaches these at all:');
for (const k of kinds.filter((k) => builtOf(k) * 10 <= den.get(k)).sort((a, b) => den.get(b) - den.get(a))) {
  console.log(`  ${k.padEnd(12)} built ${String(builtOf(k)).padStart(3)}/${String(den.get(k)).padStart(3)}`);
}
