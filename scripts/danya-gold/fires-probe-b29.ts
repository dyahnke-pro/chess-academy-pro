// Probe for builder b29: the facts our computers say on each listed idea's own
// (readFen ?? fen, san) pair, rules off. Usage: tsx fires-probe-b29.ts <pairs.json> <out.jsonl> [ids,...] [computer]
import { readFileSync, appendFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const [pairsFile, outFile, idList, comp] = process.argv.slice(2);
const pairs = JSON.parse(readFileSync(pairsFile, 'utf8')) as Array<{ id: string; fen: string; readFen: string | null; san: string }>;
const seats: Record<string, 'w' | 'b'> = JSON.parse(readFileSync(`${process.env.DANYA_FACTS_DIR ?? 'data/danya-build-benchmark-r7'}/seats.json`, 'utf8'));
const want = idList && idList !== '-' ? new Set(idList.split(',')) : null;
for (const p of pairs) {
  const vid = p.id.split('~')[0];
  if (want && !want.has(p.id)) continue;
  const v = vid.split('#')[0];
  const fs = factsOn(p.readFen ?? p.fen, p.san, seats[v], { history: null, video: v }).filter((f) => !comp || f.computer === comp);
  appendFileSync(outFile, JSON.stringify({ id: p.id, facts: fs.map((f) => [f.computer, f.text]) }) + '\n');
  console.log(p.id, fs.length);
}
