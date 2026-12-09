// Builder C: one gold row read exactly as danyaGoldFires reads it.
//   npx tsx scripts/danya-gold/fires-row-c.ts <file> <id>
import { readFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const [file, id] = process.argv.slice(2);
const r = (JSON.parse(readFileSync(`scripts/danya-gold/${file}`, 'utf8')) as Array<Record<string, any>>).find((x) => (x.id ?? `${x.video}#${x.idea}`) === id)!;
const fs = factsOn(r.readFen ?? r.fen, r.san, r.student ?? 'w', { history: r.history ?? null, video: r.game ?? r.video }).filter((f) => f.computer === r.computer);
const norm = (t: string): string => t.replace(/[…]/g, '').replace(/\s+/g, ' ').toLowerCase();
console.log(fs.some((f) => norm(f.text).includes(norm(r.claim))) ? 'FIRES' : 'MISS', '|', r.claim);
for (const t of new Set(fs.map((f) => f.text))) console.log('  ', t.slice(0, 220));
