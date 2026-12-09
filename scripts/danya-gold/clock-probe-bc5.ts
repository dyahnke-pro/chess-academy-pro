// Probe: the clock facts habitMoments says on each row of a fires file
// (DANYA_FACTS_DIR = the row's bench dir). Args: <fires.json> [id-substring].
import { readFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const [file, only] = process.argv.slice(2);
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<Record<string, string>>;
for (const r of rows) {
  if (only ? !r.id.includes(only) : !/clock/.test(`${r.why ?? ''}${r.claim ?? ''}`)) continue;
  const fs = factsOn(r.readFen ?? r.fen, r.san, r.student as 'w');
  const clk = fs.filter((f) => f.computer === 'habitMoments' && /clock|time|fast|rated/.test(f.text));
  console.log(`\n${r.id} [${r.student}] ${r.idea}`);
  for (const f of new Set(clk.map((x) => x.text))) console.log('   >', f);
}
