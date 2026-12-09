import { readFileSync } from 'node:fs';
import { factsOn } from '../src/test/danyaFactsOn';
const rows = JSON.parse(readFileSync('scripts/danya-gold/fires-ba8.json', 'utf8')).filter((r: any) => !r.status);
const only = process.argv[2]?.split(',');
let ok = 0, n = 0;
for (const r of rows) {
  if (only && !only.includes(r.id)) continue;
  n++;
  const f = factsOn(r.readFen ?? r.fen, r.san, r.student, { video: r.video }).filter((x: any) => x.computer === r.computer);
  const said = f.some((x: any) => x.text.toLowerCase().includes(r.claim.toLowerCase()));
  if (said) ok++; else console.log('MISS', r.id, r.san, f.map((x: any) => x.text.slice(0, 80)).join(' | '));
}
console.log(`fired ${ok}/${n}`);
