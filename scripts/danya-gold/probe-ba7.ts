// Probe (Builder A, games 31–34 lessons): the facts our computers say on each
// gap idea's own (board, move) pairs. Args: <gaps.json> [id-substring] [computer-regex]
import { readFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const [file, only, comp] = process.argv.slice(2);
const seats = JSON.parse(readFileSync(`${process.env.DANYA_FACTS_DIR}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>;
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; idea: string; kind: string; pairs: [string, string][] }>;
const re = new RegExp(comp ?? 'situationLesson|habitMoments');
for (const r of rows) {
  if (only && !r.id.includes(only)) continue;
  const video = r.id.split('#')[0];
  console.log(`\n${r.id} [${seats[video]}] ${r.kind}: ${r.idea}`);
  for (const [fen, san] of r.pairs) {
    const fs = factsOn(fen, san, seats[video], { video });
    const hit = [...new Set(fs.filter((f) => re.test(f.computer)).map((f) => `${f.computer}: ${f.text}`))];
    console.log(`  ${san} @ ${fen}`);
    for (const t of hit) console.log('   >', t);
  }
}
