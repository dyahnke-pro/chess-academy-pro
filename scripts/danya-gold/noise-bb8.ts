// Noise (Builder b2, r6 lessons): the share of r6's graded (board, move) pairs on which each new lesson fires,
// by lesson:event (no engine needed). Args: <jobs.json>
import { readFileSync } from 'node:fs';
import { situationLessons } from '../../src/services/situationLesson';
const jobs = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Array<{ id: string; pairs: [string, string][] }>;
const pairs = new Set<string>();
for (const j of jobs) for (const [fen, san] of j.pairs) pairs.add(`${fen}|${san}`);
const S = /^(ocb-attack|isolani-avoid|rim-knight-theme|h-pawn-fianchetto|knight-pin-wait|bishop-before-pawn|queen-trade-defence|mirror-opening|f-pawn-early|discovered-checks|mate-square)$/;
const count = new Map<string, number>();
let n = 0;
for (const p of pairs) {
  const [fen, san] = p.split('|');
  n += 1;
  const seen = new Set<string>();
  for (const l of situationLessons(fen, san)) if (S.test(l.id) && 'event' in l) { seen.add(l.id); seen.add(`${l.id}:${l.event}`); }
  for (const k of seen) count.set(k, (count.get(k) ?? 0) + 1);
}
console.log(`pairs ${n}`);
for (const [k, v] of [...count].sort()) console.log(`${k}: ${v} (${(100 * v / n).toFixed(1)}%)`);
