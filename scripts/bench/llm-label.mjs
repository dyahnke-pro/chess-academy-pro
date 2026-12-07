// OFFLINE LABELLER — path A of the decider retune (David 2026-12-06: "lets do
// both and see which one works better"). For each bench note: his note, and
// every fact our computers built on that board, numbered. DeepSeek answers
// which facts state an idea he said. TRAINING LABELS ONLY: nothing here runs in
// the app or writes a word the student hears; the app's order stays a fixed,
// deterministic formula. Scored against the hand gold set before any use
// (`data/danya-gold/*.json`, must agree ≥ 85%).
//
//   DEEPSEEK_KEY=… node scripts/bench/llm-label.mjs <dump.jsonl> <out.jsonl>
//
// Resumable: a note already in <out> is skipped.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

const [DUMP, OUT] = process.argv.slice(2);
const KEY = process.env.DEEPSEEK_KEY;
if (!DUMP || !OUT || !KEY) { console.error('usage: DEEPSEEK_KEY=… node llm-label.mjs <dump.jsonl> <out.jsonl>'); process.exit(2); }
const done = new Set(existsSync(OUT) ? readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).id) : []);
const notes = readFileSync(DUMP, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

const SYSTEM = `You compare a chess teacher's note about one move with statements a program made about the same position.
First list the teacher's POINTS: the reasons, plans, threats, weaknesses, tactics or warnings he teaches. A plain report of the move ("Black takes on c4", "you castle") is NOT a point.
Then, for each point, mark a statement ONLY if it makes that same point: the same reason about the same piece, square or target, for the same side.
Never mark: a statement that just describes the move (develops, brings out, completes the trade, grabs space) unless the teacher's point is exactly that; a statement that mentions the same square for a different reason; a statement of the opposite; a generic rule or habit; a list of weak spots.
When unsure, do not mark. An empty list is a fine answer.
Answer JSON only: {"matches":[{"idea":"<the teacher's point, a few words>","facts":[<numbers>]}]}.`;

async function label(n) {
  const facts = n.facts.map((f, i) => `${i}. ${f.text}`).join('\n');
  const user = `Move just played: ${n.san} (${n.own ? 'by the student' : 'by the opponent'}).\nTeacher's note: ${n.danyaText}\n\nProgram statements:\n${facts}`;
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify({ model: 'deepseek-chat', temperature: 0, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] }),
  });
  if (!res.ok) throw new Error(`deepseek ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = await res.json();
  const parsed = JSON.parse(j.choices[0].message.content);
  return (parsed.matches ?? []).map((m) => ({ idea: String(m.idea ?? ''), computers: [...new Set((m.facts ?? []).map((i) => n.facts[i]?.computer).filter(Boolean))], facts: m.facts ?? [] }));
}

let k = 0;
for (const n of notes) {
  if (done.has(n.id) || !n.facts?.length) continue;
  try {
    const matches = await label(n);
    appendFileSync(OUT, JSON.stringify({ id: n.id, matches }) + '\n');
  } catch (e) { console.error(n.id, String(e).slice(0, 200)); }
  if (++k % 25 === 0) console.log(`${k} labelled`);
}
console.log('done', k);
