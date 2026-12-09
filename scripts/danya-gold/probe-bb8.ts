// Probe (Builder b2, r6 lessons): the r6 lesson triggers on each listed idea's pairs, board-only then via factsOn.
// Args: <id,id,...> [--facts]
import { readFileSync } from 'node:fs';
import { situationLessons } from '../../src/services/situationLesson';
import { factsOn } from '../../src/test/danyaFactsOn';
const ids = process.argv[2].split(',');
const facts = process.argv.includes('--facts');
const jobs = JSON.parse(readFileSync('/home/claude/wt-r1/audit-reports/danya-grade-jobs-r6.json', 'utf8')) as Array<{ id: string; idea: string; pairs: [string, string][] }>;
const seats = JSON.parse(readFileSync(`${process.env.DANYA_FACTS_DIR}/seats.json`, 'utf8')) as Record<string, 'w' | 'b'>;
const NEWC = /situation:(ocb-attack|isolani-avoid|rim-knight-theme|h-pawn-fianchetto|knight-pin-wait|bishop-before-pawn|queen-trade-defence|mirror-opening|f-pawn-early|discovered-checks|mate-square)/;
const NEW = /^(ocb-attack|isolani-avoid|rim-knight-theme|h-pawn-fianchetto|knight-pin-wait|bishop-before-pawn|queen-trade-defence|mirror-opening|f-pawn-early|discovered-checks|mate-square)$/;
for (const j of jobs) {
  if (!ids.includes(j.id)) continue;
  const video = j.id.split('#')[0];
  console.log(`\n${j.id} [${seats[video]}]: ${j.idea}`);
  for (const [fen, san] of j.pairs) {
    console.log(`  ${san} @ ${fen}`);
    for (const l of situationLessons(fen, san)) if (NEW.test(l.id)) console.log('   L', JSON.stringify(l));
    if (facts) for (const f of factsOn(fen, san, seats[video], { video }) as Array<{ computer: string; text: string; claims?: string[] }>) if (f.computer === 'situationLesson' && (f.claims ?? []).some((c) => NEWC.test(c))) console.log('   >', (f.claims ?? []).slice(1).join(' '), '::', f.text);
  }
}
