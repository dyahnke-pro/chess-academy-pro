// LABEL OUR FACTS AGAINST HIS OWN IDEA SENTENCES (David 2026-12-04: "I still
// don't think you are doing this correctly … research the best way").
//
// 🔴 WHY THIS EXISTS. The handover bar was first fitted against
// `thought_replay.covers` — a label that calls a fact "he said this" when his
// note and our fact merely hit the SAME REGEX BUCKET, with no board check at
// all for 24 of the 37 buckets (plan, theory, material, develop …). Measured
// by hand on five gold boards (audit-reports/.fixtures/danya-train/
// hand-labels.json, written before this script ran): of 18 facts that label
// called "said", 2 were his idea. 11% precision. Everything fitted on it — the
// 0.677 held-out AUC, the whole bar sweep — was fitted to noise, which is why
// richer features could not move it and why more training notes bought 0.002.
//
// THE LABEL IS NOW HIS OWN WORDS. His cloud file carries, per idea, the
// sentence HE wrote and the squares it is about
// (`build-idea-training.mjs` joins them to our boards by timestamp). This
// script asks, per board: which of OUR fact sentences express which of HIS
// idea sentences? That is a reading task on two pieces of prose, so a model
// reads it.
//
// 🔒 G0 IS UNTOUCHED. The model is an ANNOTATOR, offline, building a training
// set. It decides nothing at runtime and ships nothing: the artifact is the
// fitted weights in `src/data/danya-idea-prior.json`. No call to this script
// happens in the app, and his sentences never enter the repo (every path here
// is under the gitignored audit-reports/).
//
// THE ANNOTATOR IS ITSELF MEASURED. `--validate` scores its labels against the
// hand labels and prints precision/recall/agreement, because an unvalidated
// annotator is the same disease one layer up.
//
//   node scripts/bench/label-with-annotator.mjs <dump.jsonl> [--out <file>] [--validate] [--limit N]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const args = process.argv.slice(2);
const DUMP = args.find((a) => !a.startsWith('--'));
const flag = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? dflt) : dflt;
};
const OUT = flag('out', 'audit-reports/.fixtures/danya-train/annotator-labels.json');
const LIMIT = Number(flag('limit', '0')) || Infinity;
const VALIDATE = args.includes('--validate');
const GOLD = 'audit-reports/.fixtures/danya-train/labels.json';
const HAND = 'audit-reports/.fixtures/danya-train/hand-labels.json';
const KEY = process.env.DEEPSEEK_KEY ?? process.env.VITE_DEEPSEEK_API_KEY;

if (!DUMP || !existsSync(DUMP)) {
  console.error('usage: node scripts/bench/label-with-annotator.mjs <dump.jsonl> [--out f] [--validate]');
  process.exit(1);
}
if (!existsSync(GOLD)) {
  console.error(`missing ${GOLD} — run scripts/bench/build-idea-training.mjs first.`);
  process.exit(1);
}
if (!KEY) {
  console.error('no DEEPSEEK_KEY in env.');
  process.exit(1);
}

/** HIS JOIN DILUTES, AND A DILUTED BOARD IS POISON EITHER WAY. The timestamp
 *  join files an idea under the last move played before he said it, so a video
 *  whose move clock is sparse dumps a long stretch of talk onto one ply: one
 *  ply-11 opening board carries 54 ideas, endgame conversion among them.
 *  Measured over the 3,587 gold boards: 2% of boards hold 22% of the ideas.
 *  Dropped, not guessed — 3,449 boards and 71% of the ideas survive. */
const DILUTION_CEILING = 5;

const gold = JSON.parse(readFileSync(GOLD, 'utf8'));
const notes = readFileSync(DUMP, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));

/** TWO SOURCES FOR HIS IDEAS, AND THE SPOKEN ONE NEEDS NO ENGINE TIME. The
 *  cloud file's hand tags are the cleanest (he wrote one sentence per idea and
 *  named its kind), but only boards the bench has dumped carry our facts
 *  beside them. Every bench dump ALSO carries `danyaText` — his real spoken
 *  words at that position from the voiced corpus — so a dump already on disk
 *  can be labelled with no new reads by taking his sentences as the ideas.
 *  Both are his words; only the tagging differs, so each labelled idea records
 *  which source it came from and they are never silently pooled. */
const SENTENCE = /(?<=[.!?])\s+(?=[A-Z"“…])/;
const hisIdeasFor = (n) => {
  const tags = gold[n.id];
  if (tags?.length) return { source: 'tagged', ideas: tags };
  const said = String(n.danyaText ?? '').replace(/\s+/g, ' ').trim();
  if (!said) return null;
  const ideas = said.split(SENTENCE)
    .map((s) => s.trim())
    /** A fragment under ~40 characters is a filler clause ("Let's see.",
     *  "Okay so."), not an idea, and would score as a free miss. */
    .filter((s) => s.length >= 40)
    .map((s) => ({ kind: 'spoken', idea: s }));
  return ideas.length ? { source: 'spoken', ideas } : null;
};

const boards = notes
  .map((n) => ({ n, his: hisIdeasFor(n) }))
  .filter(({ n, his }) => his && !(his.source === 'tagged' && his.ideas.length > DILUTION_CEILING))
  .slice(0, LIMIT);
const diluted = notes.filter((n) => (gold[n.id]?.length ?? 0) > DILUTION_CEILING).length;
const tagged = boards.filter((b) => b.his.source === 'tagged').length;
console.log(`${boards.length} boards to label — ${tagged} from his hand tags, `
  + `${boards.length - tagged} from his spoken words (${diluted} dropped as diluted); `
  + `${boards.reduce((s, b) => s + b.n.facts.length, 0)} facts`);

/** 🔴 ONE QUESTION PER IDEA OF HIS, NOT PER FACT OF OURS (2026-12-04, the
 *  second correction of the day). The first prompt asked the fact-first
 *  question — "which of our sentences did he say?" — and it cannot be
 *  answered reliably by anyone: on his "develop the bishop AND take the sting
 *  out of Nxe4", the annotator matched our three bare "Bd3 develops"
 *  sentences and a hand read matched the two that say "guards e4". Both are
 *  defensible, and with positives at 3% of facts one such split puts
 *  precision at zero. So the question is turned around to the one the locked
 *  benchmark standard asks — per HIS idea, do we express it, and with which
 *  sentence — which has a single best answer, is far more stable between
 *  readers, and yields the coverage table directly. The grade is the training
 *  weight; grade 0 is a genuine miss and names which of the five reasons it
 *  is (no computer / wrong on this board / computed but dropped). */
const PROMPT = (hisIdeas, facts) => `You are labelling training data for a chess teaching app.

A strong coach taught a chess position and wrote down each idea he taught, one sentence each. Separately, the app's own calculators produced candidate sentences about the same position. For EACH of the coach's ideas, find the app sentence that comes CLOSEST to expressing it, and grade how close.

THE COACH'S IDEAS:
${hisIdeas.map((d, i) => `  I${i}: ${d.idea}`).join('\n')}

THE APP'S SENTENCES:
${facts.map((f, i) => `  F${i}: ${f.text}`).join('\n')}

For each idea answer: the closest sentence's index, and a grade.
  3 = says the coach's idea, including its POINT (the why, the consequence, the plan)
  2 = says the same idea but leaves out its point, or states only half of it
  1 = touches the same move or square but is a different idea
  0 = nothing here is about this idea at all; "fact" must then be null

Rules:
- Judge the IDEA, never shared words. "strikes at the pawn on e4" and "the advance is the main line here" share a square and are different ideas.
- Pick exactly ONE closest sentence per idea, the best one. If several are equally close, pick the one that carries the point.
- Board description the coach did not teach ("it develops", "you're slightly better") is at most a 1, even when true.
- Be strict about grade 3: the sentence must carry WHY, not only WHAT.
- A grade of 0 is a normal, useful answer. Do not reach for a match.

Answer with JSON only, no prose: {"ideas": [{"idea": <int>, "fact": <int|null>, "grade": 0|1|2|3}], "notes": "<one short line>"}`;

async function label({ n: note, his }) {
  const hisIdeas = his.ideas;
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify({
      model: 'deepseek-chat',
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: PROMPT(hisIdeas, note.facts) }],
    }),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  const body = await res.json();
  const parsed = JSON.parse(body.choices[0].message.content);
  /** The grade a fact carries is the best grade any of his ideas gave it: one
   *  sentence can be the closest match for two of his ideas. */
  const grade = note.facts.map(() => 0);
  const ideaOf = note.facts.map(() => null);
  const ideas = [];
  for (const m of parsed.ideas ?? []) {
    if (!Number.isInteger(m.idea) || m.idea < 0 || m.idea >= hisIdeas.length) continue;
    const g = Number.isInteger(m.grade) ? Math.max(0, Math.min(3, m.grade)) : 0;
    const f = Number.isInteger(m.fact) && m.fact >= 0 && m.fact < grade.length ? m.fact : null;
    ideas.push({ idea: m.idea, kind: hisIdeas[m.idea].kind, fact: g > 0 ? f : null, grade: g });
    if (f !== null && g > grade[f]) { grade[f] = g; ideaOf[f] = m.idea; }
  }
  /** `said` is the training label: a fact that is the closest match for one of
   *  his ideas and carries at least half of it. A grade-1 fact shares a square
   *  and is a different idea, so it is not his. */
  const said = grade.map((g) => g >= 2);
  return {
    id: note.id, labelSource: his.source, hisIdeas: hisIdeas.length,
    ideas, said, grade, ideaOf, notes: parsed.notes ?? '',
  };
}

/** Four at a time: enough to finish the gold corpus in one sitting, few enough
 *  that a rate limit is a retry rather than a lost run. */
const POOL = 4;
const out = {};
let done = 0, failed = 0;
const queue = [...boards];
await Promise.all(Array.from({ length: POOL }, async () => {
  while (queue.length) {
    const item = queue.shift();
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        out[item.n.id] = await label(item);
        break;
      } catch (err) {
        if (attempt === 2) { failed++; console.error(`  ${item.n.id}: ${String(err).slice(0, 120)}`); }
        else await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      }
    }
    if (++done % 25 === 0 || !queue.length) {
      console.log(`  labelled ${done}/${boards.length} (${failed} failed)`);
      writeFileSync(OUT, JSON.stringify(out));
    }
  }
}));
writeFileSync(OUT, JSON.stringify(out));
const saidTotal = Object.values(out).reduce((s, r) => s + r.said.filter(Boolean).length, 0);
const factTotal = Object.values(out).reduce((s, r) => s + r.said.length, 0);
console.log(`wrote ${OUT}: ${Object.keys(out).length} boards, ${saidTotal}/${factTotal} facts said `
  + `(${(saidTotal / factTotal * 100).toFixed(1)}%)`);

/** THE COVERAGE TABLE, which is what the benchmark standard asks for: per idea
 *  of his, do we say it (3), say it without its point (2), merely touch it (1),
 *  or miss it (0) — broken out by his own kind, so the build order is the
 *  biggest group of misses rather than a guess. */
const byGrade = [0, 0, 0, 0];
const byKind = new Map();
const bySource = new Map();
for (const r of Object.values(out)) {
  const src = bySource.get(r.labelSource) ?? [0, 0, 0, 0];
  for (const i of r.ideas) {
    src[i.grade]++; bySource.set(r.labelSource, src);
    byGrade[i.grade]++;
    const k = byKind.get(i.kind) ?? [0, 0, 0, 0];
    k[i.grade]++; byKind.set(i.kind, k);
  }
}
const ideasTotal = byGrade.reduce((a, b) => a + b, 0) || 1;
console.log(`\nHIS IDEAS, COVERED (${ideasTotal}):`);
console.log(`  3 said with its point  ${byGrade[3]} (${(byGrade[3] / ideasTotal * 100).toFixed(0)}%)`);
console.log(`  2 said, point missing  ${byGrade[2]} (${(byGrade[2] / ideasTotal * 100).toFixed(0)}%)`);
console.log(`  1 touched, not it      ${byGrade[1]} (${(byGrade[1] / ideasTotal * 100).toFixed(0)}%)`);
console.log(`  0 missed outright      ${byGrade[0]} (${(byGrade[0] / ideasTotal * 100).toFixed(0)}%)`);
if (bySource.size > 1) {
  console.log(`\nBY WHERE HIS IDEAS CAME FROM (the two sources are never pooled):`);
  for (const [src, g] of bySource) {
    const n = g.reduce((a, b) => a + b, 0);
    console.log(`  ${src.padEnd(7)} ${n} ideas — 3:${g[3]} 2:${g[2]} 1:${g[1]} 0:${g[0]}  `
      + `(said with its point ${(g[3] / n * 100).toFixed(0)}%)`);
  }
}
console.log(`\nBY HIS OWN KIND (worst first — this is the build order):`);
[...byKind.entries()]
  .map(([k, g]) => ({ k, n: g.reduce((a, b) => a + b, 0), said: g[2] + g[3], g }))
  .sort((a, b) => (a.said / a.n) - (b.said / b.n) || b.n - a.n)
  .forEach(({ k, n, said, g }) => console.log(
    `  ${k.padEnd(20)} ${String(said).padStart(3)}/${String(n).padEnd(3)} said `
    + `(${String(Math.round(said / n * 100)).padStart(3)}%)   grades 3:${g[3]} 2:${g[2]} 1:${g[1]} 0:${g[0]}`));

if (VALIDATE) {
  if (!existsSync(HAND)) { console.error(`\nno ${HAND} to validate against.`); process.exit(0); }
  const hand = JSON.parse(readFileSync(HAND, 'utf8')).boards;
  let tp = 0, fp = 0, fn = 0, agree = 0, n = 0;
  for (const [id, h] of Object.entries(hand)) {
    const got = out[id];
    if (!got) { console.log(`  (${id} not labelled — skipped)`); continue; }
    h.said.forEach((mine, i) => {
      const theirs = got.said[i] ?? false;
      n++; if (mine === theirs) agree++;
      if (mine && theirs) tp++; else if (!mine && theirs) fp++; else if (mine && !theirs) fn++;
    });
  }
  const pct = (x) => `${(x * 100).toFixed(0)}%`;
  console.log(`\nAGAINST MY HAND LABELS (${n} facts): agreement ${pct(agree / n)}`);
  console.log(`  precision ${tp + fp ? pct(tp / (tp + fp)) : 'n/a'} (${tp} right of ${tp + fp} called said)`);
  console.log(`  recall    ${tp + fn ? pct(tp / (tp + fn)) : 'n/a'} (${tp} of ${tp + fn} I called said)`);
  console.log(`  the regex label it replaces scored 11% precision / 50% recall on the same facts.`);
}
