// Probe (Builder A, r6): does each fires row's computer say its claim on its board? Args: <fires.json> [id-substring]
import { readFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const [file, only] = process.argv.slice(2);
const norm = (t: string): string => t.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ');
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<Record<string, string>>;
for (const r of rows) {
  if (r.status || (only && !r.id.includes(only))) continue;
  const fs = factsOn(r.readFen ?? r.fen, r.san, r.student as 'w', { video: r.video }).filter((f) => f.computer === r.computer);
  const ok = fs.some((f) => norm(f.text).includes(norm(r.claim)));
  console.log(`${ok ? 'FIRE' : 'MISS'} ${r.id} ${r.computer} "${r.claim}"`);
  if (!ok) for (const t of new Set(fs.map((f) => f.text))) console.log('    >', t.slice(0, 220));
}
