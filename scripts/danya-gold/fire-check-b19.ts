// Check (Builder b19): run factsOn on fire rows (ids as arg, or all) and report whether the claim is in a fact of that computer.
import { readFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const norm = (s: string): string => s.replace(/…/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const ids = process.argv[2] ? new Set(process.argv[2].split(',')) : null;
for (const r of JSON.parse(readFileSync(process.env.FIRES ?? 'scripts/danya-gold/fires-b19.json', 'utf8'))) {
  if (r.status || (ids && !ids.has(r.id))) continue;
  const fs = factsOn(r.readFen ?? r.fen, r.san, r.student, { history: r.history ?? null, video: r.video }) as Array<{ computer: string; text: string }>;
  const ok = fs.some((f) => f.computer === r.computer && norm(f.text).includes(norm(r.claim)));
  console.log(ok ? 'FIRE' : 'MISS', r.id, r.computer);
}
