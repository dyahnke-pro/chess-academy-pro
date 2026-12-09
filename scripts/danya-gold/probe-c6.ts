// Probe: for each id, print the gold idea, its pairs, and what each computer
// says on each pair (COMP filters, GREP filters text). Round from RN env.
import { readFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const RN = process.env.RN ?? 'r5';
const jobs = new Map((JSON.parse(readFileSync(`/home/claude/wt-r1/audit-reports/danya-grade-jobs-${RN}.json`, 'utf8')) as any[]).map((j) => [j.id, j]));
const seats = JSON.parse(readFileSync(`data/danya-build-benchmark-${RN}/seats.json`, 'utf8'));
const COMP = process.env.COMP; const GREP = process.env.GREP ? new RegExp(process.env.GREP, 'i') : null;
for (const id of process.argv[2].split(',')) {
  const j = jobs.get(id); const v = id.split('#')[0];
  console.log(`\n=== ${id} [${j?.kind}] ${j?.idea}\n    fen ${j?.fen}`);
  if (!j) continue;
  const extra = process.env.SANS ? process.env.SANS.split(',').map((s) => [process.env.FEN ?? j.fen, s]) : [];
  for (const [fen, san] of [...j.pairs, ...extra]) {
    console.log(`  -- ${san} on ${fen}`);
    const seen = new Set<string>();
    for (const f of factsOn(fen, san, seats[v], { video: v })) {
      if (COMP && !COMP.split(',').includes(f.computer)) continue;
      if (GREP && !GREP.test(f.text)) continue;
      const k = f.computer + f.text; if (seen.has(k)) continue; seen.add(k);
      console.log(`    ${f.computer}: ${f.text.slice(0, 260)}`);
    }
  }
}
