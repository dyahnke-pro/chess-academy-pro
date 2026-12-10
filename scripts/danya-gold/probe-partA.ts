// partA fixer probe: what Review (and the lesson) say on each row's own board.
import { readFileSync, existsSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
import type { ThoughtFact } from '../../src/services/thoughtComposer';
const [file] = process.argv.slice(2);
const only = process.env.ONLY?.split(',');
const seatFile = `${process.env.DANYA_FACTS_DIR}/seats.json`;
const seats = (existsSync(seatFile) ? JSON.parse(readFileSync(seatFile, 'utf8')) : {}) as Record<string, 'w' | 'b'>;
const rows = JSON.parse(readFileSync(file, 'utf8')) as Array<{ id: string; fen: string; san: string; computer: string; claim: string; idea: string; student?: 'w' | 'b' }>;
for (const r of rows) {
  if (only && !only.includes(r.id)) continue;
  const video = r.id.split('#')[0];
  const student = (r.student as 'w' | 'b') ?? seats[video] ?? 'w';
  const s = { live: [] as ThoughtFact[], review: [] as ThoughtFact[] };
  const held = { live: [] as Array<{ fact: ThoughtFact; why: string }>, review: [] as Array<{ fact: ThoughtFact; why: string }> };
  const all = factsOn(r.fen, r.san, student, { video, spoken: s, held });
  console.log(`\n=== ${r.id} ${r.san} [${r.computer}] IDEA: ${r.idea}\n  CLAIM: ${r.claim}`);
  for (const f of s.review) console.log(`  R ${f.computer === r.computer ? '**' : '  '} ${f.computer}: ${f.text}`);
  for (const h of held.review) if (h.fact.computer === r.computer) console.log(`  HELD ${h.why}: ${h.fact.text}`);
  if (process.env.FACTS) for (const f of all) if (f.computer === r.computer) console.log(`  F ${f.text}`);
  if (process.env.LIVE) for (const f of s.live) console.log(`  L ${f.computer === r.computer ? '**' : '  '} ${f.computer}: ${f.text}`);
}
