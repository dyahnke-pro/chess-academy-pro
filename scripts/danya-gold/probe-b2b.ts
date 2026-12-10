// Probe for builder b2b: every (id, fen, san) item of one round — the facts our
// computers compute, and what Review / the lesson keep or hold (rules off).
// Usage: DANYA_FACTS_DIR=… tsx probe-b2b.ts <items.json> <out.jsonl> <round> [ids,...]
import { readFileSync, appendFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
const [file, outFile, round, idList] = process.argv.slice(2);
const items = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; round: string; fen: string; san: string; student: 'w' | 'b' }>;
const want = idList ? new Set(idList.split(',')) : null;
for (const p of items) {
  if (p.round !== round) continue;
  if (want && !want.has(p.id)) continue;
  const v = p.id.split('#')[0];
  const spoken = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] };
  const held = { live: [] as Array<{ fact: ThoughtFact; why: string }>, review: [] as Array<{ fact: ThoughtFact; why: string }> };
  let facts: ThoughtFact[] = [];
  const t0 = Date.now();
  try { facts = factsOn(p.fen, p.san, p.student, { history: null, video: v, spoken, held }); } catch (e) { console.log(p.id, 'threw', String(e).slice(0, 80)); }
  const pick = (fs: ThoughtFact[]): Array<[string, string]> => fs.map((f) => [f.computer, f.text]);
  appendFileSync(outFile, JSON.stringify({ id: p.id, fen: p.fen, san: p.san, facts: pick(facts), review: pick(spoken.review), live: pick(spoken.live), heldReview: held.review.map((h) => [h.why, h.fact.computer, h.fact.text]) }) + '\n');
  console.log(p.id, p.san, facts.length, spoken.review.length, Date.now() - t0, 'ms');
}
