// Noise (Builder b19): the share of a round's graded (board, move) pairs on which each b19 lesson fires, by lesson:event.
// Args: <jobs.json>
import { readFileSync } from 'node:fs';
import { situationLessons } from '../../src/services/situationLesson';
const jobs = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Array<{ pairs: [string, string][] }>;
const S = /^(king-decoy|bishop-squares|f-lever|h-pawn-sac|stop-push|guard-first|unmask-bishop|kick-route|passive-side|allows-mate|knight-road|past-guard|pin-purpose|diagonal-opened|home-knight-roads|knight-outpost|castled-trick|home-piece-blocks|gives-up-square)$/;
const pairs = new Set<string>();
for (const j of jobs) for (const [fen, san] of j.pairs) pairs.add(`${fen}|${san}`);
const count = new Map<string, number>();
for (const p of pairs) {
  const [fen, san] = p.split('|');
  const seen = new Set<string>();
  for (const l of situationLessons(fen, san)) if (S.test(l.id) && 'event' in l) seen.add(`${l.id}:${l.event}`);
  for (const k of seen) count.set(k, (count.get(k) ?? 0) + 1);
}
console.log(`pairs ${pairs.size}`);
for (const [k, v] of [...count].sort()) console.log(`${k}: ${v} (${(100 * v / pairs.size).toFixed(1)}%)`);
