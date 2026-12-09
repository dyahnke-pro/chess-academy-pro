// Probe for builder b29 (purpose round): on each item's (fen, san) pair, the
// facts our computers compute and what the Review and lesson composers KEEP
// (`spokenOn`), rules off. Usage: tsx purpose-probe-b29.ts <items.json> <out.jsonl> [shard i/n] [ids,...]
// items: [{ id, fen, san, student }]; DANYA_FACTS_DIR set per round by the caller.
import { readFileSync, appendFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
const [file, outFile, shard, idList] = process.argv.slice(2);
const items = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; fen: string; san: string; student: 'w' | 'b' }>;
const [si, sn] = (shard && shard !== '-' ? shard : '0/1').split('/').map(Number);
const want = idList ? new Set(idList.split(',')) : null;
items.forEach((p, k) => {
  if (k % sn !== si) return;
  if (want && !want.has(p.id)) return;
  const v = p.id.split('#')[0];
  const spoken = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] };
  let facts: ThoughtFact[] = [];
  try { facts = factsOn(p.fen, p.san, p.student, { history: null, video: v, spoken }); } catch (e) { console.log(p.id, 'threw', String(e).slice(0, 80)); }
  const pick = (fs: ThoughtFact[]): Array<[string, string]> => fs.map((f) => [f.computer, f.text]);
  appendFileSync(outFile, JSON.stringify({ id: p.id, fen: p.fen, san: p.san, facts: pick(facts), review: pick(spoken.review), live: pick(spoken.live) }) + '\n');
  console.log(p.id, facts.length, spoken.review.length);
});
