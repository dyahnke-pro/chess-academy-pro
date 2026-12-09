// Builder b29's own read of its fire rows (rules off, r7 reads): does each
// row's computer say its claim on its board? Prints one line a row.
import { readFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const norm = (t: string): string => t.replace(/[…]/g, '').replace(/\s+/g, ' ').toLowerCase();
const rows = JSON.parse(readFileSync(process.env.FIRES_FILE ?? 'scripts/danya-gold/fires-b29.json', 'utf8')) as Array<Record<string, string>>;
for (const r of rows.filter((x) => !x.status)) {
  const fs = factsOn(r.readFen ?? r.fen, r.san, r.student as 'w', { history: null, video: r.video }).filter((f) => f.computer === r.computer);
  const ok = fs.some((f) => norm(f.text).includes(norm(r.claim)));
  console.log(ok ? 'FIRES' : 'MISS ', r.id, r.computer, ok ? '' : `| ${fs.map((f) => f.text.slice(0, 160)).join(' || ')}`);
}
