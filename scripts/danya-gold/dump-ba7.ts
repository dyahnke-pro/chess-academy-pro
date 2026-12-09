// Dump (Builder A, games 31–34 lessons): every fact our computers say on each unique gap (board, move) pair,
// appended to a jsonl (resumable). Args: <gaps.json> <out.jsonl>
import { readFileSync, existsSync, appendFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const [file, out] = process.argv.slice(2);
const seats = JSON.parse(readFileSync(`${process.env.DANYA_FACTS_DIR}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>;
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; pairs: [string, string][] }>;
const done = new Set<string>();
if (existsSync(out)) for (const l of readFileSync(out, 'utf8').split('\n')) if (l) { const r = JSON.parse(l); done.add(`${r.video}|${r.fen}|${r.san}`); }
for (const r of rows) {
  const video = r.id.split('#')[0];
  for (const [fen, san] of r.pairs) {
    const k = `${video}|${fen}|${san}`;
    if (done.has(k)) continue; done.add(k);
    const fs = factsOn(fen, san, seats[video], { video });
    const facts = [...new Set(fs.map((f) => `${f.computer}: ${f.text}`))];
    appendFileSync(out, JSON.stringify({ video, fen, san, facts }) + '\n');
    console.log(k, facts.length);
  }
}
