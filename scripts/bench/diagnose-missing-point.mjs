// WHAT IS MISSING WHEN WE SAY HIS IDEA WITHOUT ITS POINT (2026-12-04, phase 2
// of WO-DANYA-BENCH-01).
//
// 🔴 WHY THIS EXISTS. `label-with-annotator.mjs` grades every idea of his 0-3:
// 3 said with its point, 2 said without it, 1 a different idea on the right
// square, 0 nothing. On the nine Sicilian speedruns that reads 5% / 45% / 31% /
// 19% — against the bench's own 92% reach, because the bench credits a fact of
// the right KIND on the right SQUARES and never reads the sentence (PLAN.md,
// "What this does NOT say").
//
// The 45% looked like one problem — the consequence chain compiled out of the
// fact (Clancey 1983: a rule states its conclusion and its justification lies
// outside it). Reading 14 pairs by hand says it is at least four, and a chain
// build serves only one of them:
//
//   ours "Qb6 attacks their pawn on b2 and their pawn on f2 at once"
//   his  "the queen swings out to b6, FORKING the pawns"        → he names the pattern
//   ours "Be3 develops, fighting for the center on f4"
//   his  "supports the knight and readies queenside castling"   → a different consequence
//   ours "several moves are equally good, not a big decision"
//   his  "the real decision is the ORDER"                       → he reframes the decision
//   his  "against a higher-rated player, force them into difficult choices"
//                                                               → judgement we never compute
//
// So this pass classifies each pair before anything is built, because the four
// want different work: a name is an abstraction (and per Clancey the one that
// makes a fact memorable), a different consequence is a selection fix inside
// the producer, a chain is the proof slot, and a judgement is a new computer.
//
// The model is an ANNOTATOR, offline. It decides nothing at runtime and ships
// nothing; his words never enter the repo (every path is under the gitignored
// audit-reports/). G0 untouched.
//
//   node scripts/bench/diagnose-missing-point.mjs <dump.jsonl> [--out f] [--limit N]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const args = process.argv.slice(2);
const DUMP = args.find((a) => !a.startsWith('--'));
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? (args[i + 1] ?? d) : d; };
const OUT = flag('out', 'audit-reports/.fixtures/danya-train/missing-point-diagnosis.json');
const LIMIT = Number(flag('limit', '0')) || Infinity;
const LABELS = 'audit-reports/.fixtures/danya-train/annotator-labels.json';
const GOLD = 'audit-reports/.fixtures/danya-train/labels.json';
const KEY = process.env.DEEPSEEK_KEY ?? process.env.VITE_DEEPSEEK_API_KEY;
for (const [p, what] of [[DUMP, 'the dump'], [LABELS, LABELS], [GOLD, GOLD]]) {
  if (!p || !existsSync(p)) { console.error(`missing ${what} — run label-with-annotator.mjs first.`); process.exit(1); }
}
if (!KEY) { console.error('no DEEPSEEK_KEY in env (the live one is in Vercel).'); process.exit(1); }

const labels = JSON.parse(readFileSync(LABELS, 'utf8'));
const gold = JSON.parse(readFileSync(GOLD, 'utf8'));
const notes = new Map(readFileSync(DUMP, 'utf8').split('\n').filter((l) => l.trim())
  .map((l) => JSON.parse(l)).map((n) => [n.id, n]));

const SENTENCE = /(?<=[.!?])\s+(?=[A-Z"“…])/;
/** His sentence for an idea index — from his hand tags where the cloud join has
 *  them, else from his spoken words in the dump, split the same way the labeller
 *  split them so the indices line up. */
function hisSentence(id, idx) {
  const tags = gold[id];
  if (tags?.length) return tags[idx]?.idea ?? null;
  const said = String(notes.get(id)?.danyaText ?? '').replace(/\s+/g, ' ').trim();
  const parts = said.split(SENTENCE).map((s) => s.trim()).filter((s) => s.length >= 40);
  return parts[idx] ?? null;
}

const pairs = [];
for (const [id, r] of Object.entries(labels)) {
  const note = notes.get(id);
  if (!note) continue;
  for (const i of r.ideas) {
    if (i.grade !== 2 || i.fact === null) continue;
    const his = hisSentence(id, i.idea);
    const f = note.facts[i.fact];
    if (his && f) pairs.push({ id, ideaIdx: i.idea, his, ours: f.text, computer: f.computer, source: f.source, kind: i.kind });
  }
}
console.log(`${pairs.length} pairs to diagnose`);

const PROMPT = (p) => `Two chess teaching sentences about the SAME position and the SAME idea. The coach's is the model; the app's reaches the same idea but is judged to be missing its point. Say WHAT is missing.

COACH: ${p.his}
APP:   ${p.ours}

Choose the ONE label that best describes what the app's sentence lacks:
- "pattern-name": the app describes the mechanism correctly but never names the pattern the coach names (fork, pin, skewer, outpost, discovered attack, overload...). The app may even be more detailed.
- "wrong-consequence": both give a consequence, but the coach's is a different and more telling one. The app's is not wrong, just not the one that matters here.
- "missing-chain": the coach follows the consequence two or more steps ("x pushes the knight back, which frees your knight, and the bishop gets g5") and the app stops at the first step.
- "judgement": the coach adds a practical or strategic judgement the app does not make at all — where the play is happening, the clock, the opponent's strength, which side of the board matters, a preference between equal moves.
- "order": the coach's point is about move ORDER or about what the real decision is, and the app does not frame it that way.
- "coach-weaker": the app's sentence is actually as good or better, and the grade-2 was harsh.

Then, in "needs", say in under 12 words what the app would have to compute to say the coach's point.

JSON only: {"label": "<one of the above>", "needs": "<short>"}`;

const POOL = 4;
const out = [];
let done = 0, failed = 0;
const queue = pairs.slice(0, LIMIT);
const total = queue.length;
await Promise.all(Array.from({ length: POOL }, async () => {
  while (queue.length) {
    const p = queue.shift();
    for (let a = 0; a < 3; a++) {
      try {
        const res = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
          body: JSON.stringify({ model: 'deepseek-chat', temperature: 0, response_format: { type: 'json_object' },
            messages: [{ role: 'user', content: PROMPT(p) }] }),
        });
        if (!res.ok) throw new Error(`${res.status}`);
        const parsed = JSON.parse((await res.json()).choices[0].message.content);
        out.push({ ...p, label: parsed.label ?? 'unknown', needs: parsed.needs ?? '' });
        break;
      } catch (err) {
        if (a === 2) { failed++; out.push({ ...p, label: 'unknown', needs: `failed: ${String(err).slice(0, 60)}` }); }
        else await new Promise((r) => setTimeout(r, 2000 * (a + 1)));
      }
    }
    if (++done % 50 === 0 || !queue.length) { console.log(`  ${done}/${total} (${failed} failed)`); writeFileSync(OUT, JSON.stringify(out, null, 1)); }
  }
}));
writeFileSync(OUT, JSON.stringify(out, null, 1));

const tally = new Map();
for (const r of out) tally.set(r.label, (tally.get(r.label) ?? 0) + 1);
console.log(`\nWHAT IS MISSING (${out.length} pairs) — this is the build order:`);
[...tally.entries()].sort((a, b) => b[1] - a[1])
  .forEach(([k, v]) => console.log(`  ${String(v).padStart(4)} (${(v / out.length * 100).toFixed(0)}%)  ${k}`));
console.log('\nby label, the producers that own it:');
for (const [label] of [...tally.entries()].sort((a, b) => b[1] - a[1])) {
  const who = new Map();
  for (const r of out) if (r.label === label) who.set(r.computer, (who.get(r.computer) ?? 0) + 1);
  const top = [...who.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c, n]) => `${c}(${n})`).join(' ');
  console.log(`  ${label.padEnd(18)} ${top}`);
}
console.log(`\nwrote ${OUT}`);
