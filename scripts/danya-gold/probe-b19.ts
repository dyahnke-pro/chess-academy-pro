// Probe (Builder b19, r7 board ideas): every fact on each listed idea's pairs (or only computer X).
// Args: <id,id,...|all> [computer] ; DANYA_FACTS_DIR = the r7 bench reads.
import { readFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const ids = process.argv[2];
const only = process.argv[3];
const jobs = JSON.parse(readFileSync('/home/claude/wt-r1/audit-reports/danya-grade-jobs-r7.json', 'utf8')) as Array<{ id: string; idea: string; pairs: [string, string][] }>;
const work = new Set((JSON.parse(readFileSync('scripts/danya-gold/work-b19.json', 'utf8')) as Array<{ id: string }>).map((x) => x.id));
const seats = JSON.parse(readFileSync(`${process.env.DANYA_FACTS_DIR}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>;
for (const j of jobs) {
  if (ids === 'all' ? !work.has(j.id) : !ids.split(',').includes(j.id)) continue;
  const video = j.id.split('#')[0];
  console.log(`\n${j.id} [${seats[video]}]: ${j.idea}`);
  for (const [fen, san] of j.pairs) {
    console.log(`  ${san} @ ${fen}`);
    const seen = new Set<string>();
    for (const f of factsOn(fen, san, seats[video], { video }) as Array<{ computer: string; text: string; claims?: string[] }>) {
      if (only && f.computer !== only) continue;
      const k = `${f.computer}|${f.text}`; if (seen.has(k)) continue; seen.add(k);
      console.log(`   > ${f.computer} [${(f.claims ?? [])[0] ?? ''}] :: ${f.text}`);
    }
  }
}
