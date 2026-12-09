// Dump (b39 DISAGREES packet): every fact our computers say on each board in
// a jsonl, so each contradiction is read against the engine. Args: <in.json> <out.jsonl>
// in.json: [{id, fen, san}]; DANYA_FACTS_DIR names the round's reads.
import { readFileSync, existsSync, appendFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const [file, out] = process.argv.slice(2);
const seats = JSON.parse(readFileSync(`${process.env.DANYA_FACTS_DIR}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>;
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; fen: string; san: string }>;
const done = new Set<string>();
if (existsSync(out)) for (const l of readFileSync(out, 'utf8').split('\n')) if (l) done.add(JSON.parse(l).id);
for (const r of rows) {
  if (done.has(r.id)) continue;
  const video = r.id.split('#')[0];
  const fs = factsOn(r.fen, r.san, seats[video] ?? 'w', { video });
  const facts = [...new Set(fs.map((f) => `${f.computer}: ${f.text}`))];
  appendFileSync(out, JSON.stringify({ id: r.id, fen: r.fen, san: r.san, facts }) + '\n');
  console.log(r.id, facts.length);
}
