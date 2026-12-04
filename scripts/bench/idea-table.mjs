#!/usr/bin/env node
/**
 * THE PER-IDEA TABLE (CLAUDE.md §"A BENCHMARK ASKS TWO QUESTIONS", David
 * 2026-12-04: "do we even calculate what he says, and then do we say it. If we
 * don't, why don't we. And we move from there. Data first").
 *
 * One row per idea he states: the position, whether a computer CALCULATED it,
 * whether the coach SAID it, and when either is no, WHICH of the five reasons
 * it is — because "we never built it" and "we built it and throw it away" look
 * identical in a coverage percentage and are not the same work.
 *
 *   1 no-computer      no fact anywhere on the board carries the idea
 *   2 dropped-pre      a fact carries it, but it never reached the composer
 *   3 held             the composer HELD it, and says why (same-idea, not-his-
 *                      idea, the bar, say-once…)
 *   4 said             it is in the sentence the student hears
 *   5 wrong-board      a fact carries it on squares he never names (a TARGETED
 *                      kind: his point is that square, so this is a different
 *                      claim however well it reads)
 *
 * 1 and 5 are a BUILD. 2 and 3 are a WIRE. The grouped counts at the end are
 * the build order.
 *
 * Reads a bench dump (`DANYA_BENCH_DUMP`), which carries, per note: his ideas
 * in the one vocabulary, the facts built, what the composer kept and what it
 * held with its reason.
 *
 * 🔴 `no-computer` MEANS NO POOL CARRIES IT — EVERY COLUMN, NOT THE LESSON'S
 * (corrected 2026-12-04, David: "Last time we ran an audit to see how many
 * ideas we compute it was not that low. Can you double check your work").
 *
 * The first version read the dump's `facts` — the LESSON's pool — and nothing
 * else, and reported a 41% build gap. Across every column the gap is 17%: 83%
 * of his ideas ARE computed somewhere, 57% reach the lesson's spoken line. The
 * 24 points between those two readings are facts another surface's pool has and
 * the lesson's does not, which is a WIRE, and reporting them as missing
 * computers would have sent a night's work to the wrong half of the problem.
 *
 * So `calculated` is the union over every column the dump carries plus the
 * lesson's own facts, and `said` stays the lesson's line. A `no-computer` row
 * is still a candidate to CHECK rather than a proven absence — the lexicon
 * cannot see a claim worded far from it ("take it on d4" is not its "take on")
 * — so read the board before building. The one thing this repo has paid for
 * twice is a computer built for an idea the coach already speaks (the
 * `capture`/SAN note in `danyaIdeaKinds.ts`, 16 of 41).
 *
 * 🔒 REFERENCE ONLY (§G9.1 step 8): his sentences stay in gitignored
 * `audit-reports/`; only the derived verdicts may be committed.
 *
 *   node scripts/bench/idea-table.mjs <dump.jsonl ...> [--md <out.md>] [--kind <k>]
 */
import fs from 'node:fs';
import { IDEA_AS_KINDS, TARGETED, LEXICON } from './idea-kinds-mirror.mjs';

const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--'));
const mdAt = args.indexOf('--md') > 0 ? args[args.indexOf('--md') + 1] : null;
const onlyKind = args.indexOf('--kind') > 0 ? args[args.indexOf('--kind') + 1] : null;
if (!files.length) { console.error('usage: idea-table.mjs <dump.jsonl ...> [--md out.md] [--kind k]'); process.exit(1); }

const SQ = /\b[a-h][1-8]\b/g;
const squaresOf = (f, to) => new Set((f.squares?.length ? f.squares : (f.text ?? '').match(SQ) ?? [to]).map((s) => s.toLowerCase()));
/** The kinds a fact states, from the idea its producer says it states. */
const kindsOf = (f) => IDEA_AS_KINDS[f.idea] ?? [];

/** THE PROSE HALF of what the student heard — the same union the scorer uses
 *  (`danyaIdeaKinds`: the producer's idea, plus what the sentence names). A
 *  first version of this table read the structured facts ALONE and called
 *  three of seven sampled captures `no-computer` when the coach had said
 *  "…Bxd2+ stops it" and "you almost always take it on d4": a build list made
 *  from that would have had computers written for lines the coach speaks.
 *  Hand-read before you trust a family's count — the two halves together still
 *  miss a claim worded far from the lexicon ("take it on d4" is not the
 *  lexicon's "take on"), so a `no-computer` row is a candidate, not a verdict. */
function proseIdeas(text, moveTo) {
  const out = [];
  for (const s of String(text ?? '').split(/(?<=[.!?])\s+(?=[A-Z…"])/)) {
    const low = s.toLowerCase();
    const named = new Set(low.match(SQ) ?? []);
    const sq = named.size > 0 ? named : new Set([moveTo]);
    for (const [kind, rx] of Object.entries(LEXICON)) if (rx.test(low)) out.push({ kind, sq });
    for (const m of s.matchAll(/\b(?:[KQRBN][a-h]?[1-8]?|[a-h])x([a-h][1-8])/g)) out.push({ kind: 'capture', sq: new Set([m[1].toLowerCase()]) });
  }
  return out;
}

const rows = [];
for (const file of files) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let r;
    try { r = JSON.parse(line); } catch { continue; }
    const to = r.to;
    const kept = (r.composer?.kept ?? []).map((f) => ({ ...f, sq: squaresOf(f, to) }));
    const held = (r.composer?.held ?? []).map((f) => ({ ...f, sq: squaresOf(f, to) }));
    const built = (r.facts ?? []).map((f) => ({ ...f, sq: squaresOf(f, to) }));
    // Every OTHER column's prose, read once a note: the pools that are not the
    // lesson's. A fact one surface computes and the lesson's pool never sees is
    // a WIRE, not a missing computer.
    const otherPools = Object.entries(r.sources ?? {})
      .filter(([id]) => id !== 'lesson' && id !== 'thought')
      .flatMap(([, v]) => proseIdeas(Array.isArray(v) ? v.join(' ') : v, to));
    const keptIds = new Set(kept.map((f) => `${f.source}|${f.idea}|${f.text}`));
    const heldIds = new Set(held.map((f) => `${f.source}|${f.idea}|${f.text}`));
    for (const d of r.danya ?? []) {
      const dsq = new Set((d.squares?.length ? d.squares : [to]).map((s) => s.toLowerCase()));
      const hits = (set) => set.filter((f) => kindsOf(f).includes(d.kind));
      const onPoint = (f) => !TARGETED.has(d.kind) || [...dsq].some((s) => f.sq.has(s));
      const kHit = hits(kept); const hHit = hits(held); const bHit = hits(built);
      const onIdea = (p) => p.kind === d.kind && (!TARGETED.has(d.kind) || [...dsq].some((s) => p.sq.has(s)));
      const pHit = proseIdeas(r.lesson, to).filter(onIdea);
      // EVERY OTHER POOL: each column's own text. A fact one surface computes
      // and the lesson's pool never sees is a WIRE, not a missing computer.
      const oHit = otherPools.filter(onIdea);
      let reason; let who = null;
      if (kHit.some(onPoint)) { reason = 'said'; who = kHit.find(onPoint).source; }
      else if (pHit.length > 0) { reason = 'said'; who = 'prose'; }
      else if (hHit.some(onPoint)) { reason = 'held'; who = `${hHit.find(onPoint).source}:${hHit.find(onPoint).why}`; }
      else if (bHit.some(onPoint)) {
        const f = bHit.find(onPoint);
        reason = keptIds.has(`${f.source}|${f.idea}|${f.text}`) || heldIds.has(`${f.source}|${f.idea}|${f.text}`) ? 'held' : 'dropped-pre';
        who = f.computer ?? f.source;
      } else if (oHit.length > 0) { reason = 'other-pool'; who = 'another surface'; }
      else if (bHit.length > 0) { reason = 'wrong-board'; who = bHit[0].computer ?? bHit[0].source; }
      else reason = 'no-computer';
      if (onlyKind && d.kind !== onlyKind) continue;
      rows.push({ id: r.id, san: r.san, fen: r.fenBefore, kind: d.kind, squares: [...dsq].join(' '), reason, who, his: (r.danyaText ?? '').slice(0, 160) });
    }
  }
}

const byReason = new Map();
const byKind = new Map();
for (const row of rows) {
  byReason.set(row.reason, (byReason.get(row.reason) ?? 0) + 1);
  const k = byKind.get(row.kind) ?? { n: 0 };
  k.n += 1; k[row.reason] = (k[row.reason] ?? 0) + 1;
  byKind.set(row.kind, k);
}
const n = rows.length || 1;
const pc = (x) => `${Math.round((100 * x) / n)}%`;
console.log(`${rows.length} of his ideas across ${files.length} dump(s)`);
for (const [reason, count] of [...byReason].sort((a, b) => b[1] - a[1])) console.log(`  ${reason.padEnd(12)} ${String(count).padStart(4)}  ${pc(count)}`);
const said = byReason.get('said') ?? 0;
const wire = (byReason.get('held') ?? 0) + (byReason.get('dropped-pre') ?? 0);
const build = (byReason.get('no-computer') ?? 0) + (byReason.get('wrong-board') ?? 0);
console.log(`\nSAID ${said} (${pc(said)})   WIRE ${wire} (${pc(wire)})   BUILD ${build} (${pc(build)})`);
console.log('\nBUILD first, by family:');
for (const [kind, k] of [...byKind].sort((a, b) => ((b[1]['no-computer'] ?? 0) + (b[1]['wrong-board'] ?? 0)) - ((a[1]['no-computer'] ?? 0) + (a[1]['wrong-board'] ?? 0))).slice(0, 14)) {
  console.log(`  ${kind.padEnd(12)} his ${String(k.n).padStart(3)}   no-computer ${String(k['no-computer'] ?? 0).padStart(3)}   wrong-board ${String(k['wrong-board'] ?? 0).padStart(3)}   held ${String(k.held ?? 0).padStart(3)}   said ${String(k.said ?? 0).padStart(3)}`);
}

if (mdAt) {
  const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const out = ['# Per-idea table — calculated, said, and why not', '',
    `${rows.length} ideas. SAID ${said}, WIRE ${wire}, BUILD ${build}.`, '',
    '| note | move | idea | squares | verdict | producer | his words (reference only) |',
    '|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.id} | ${r.san} | ${r.kind} | ${r.squares} | ${r.reason} | ${esc(r.who)} | ${esc(r.his)} |`)];
  fs.writeFileSync(mdAt, out.join('\n'));
  console.log(`\nwrote ${mdAt}`);
}
